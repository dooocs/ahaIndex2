"""Issue a single Let's Encrypt certificate and roll it out to both CDN domains."""

import argparse
from contextlib import ExitStack
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import logging
import os
import re
import socket
import ssl
import sys
import time
from urllib.request import urlopen

from acme import challenges, client, messages
import alibabacloud_oss_v2 as oss
from alibabacloud_cdn20180510 import models as cdn_models
from alibabacloud_cdn20180510.client import Client
from alibabacloud_tea_openapi import models as api
from alibabacloud_tea_util.models import RuntimeOptions
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from cryptography.x509.verification import PolicyBuilder, Store
import josepy

HOSTS = ('amazingindex.com', 'www.amazingindex.com')
BUCKET = 'amazingindex'
PRODUCTION = 'https://acme-v02.api.letsencrypt.org/directory'
STAGING = 'https://acme-staging-v02.api.letsencrypt.org/directory'
PEM = serialization.Encoding.PEM


def fingerprint(cert):
    return cert.fingerprint(hashes.SHA256()).hex()


def due(cert, now):
    lifetime = cert.not_valid_after_utc - cert.not_valid_before_utc
    return cert.not_valid_after_utc - now <= lifetime / 3


def check_names(cert):
    names = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    if set(names.get_values_for_type(x509.DNSName)) != set(HOSTS) or len(names) != 2:
        raise ValueError('Unexpected certificate names')


def validate(chain, key, staging):
    cert = chain[0]
    check_names(cert)
    if len(chain) < 2 or key.public_key() != cert.public_key():
        raise ValueError('Incomplete chain or mismatched key')
    cert.verify_directly_issued_by(chain[1])
    if not staging:
        roots = ssl.create_default_context().get_ca_certs(binary_form=True)
        store = Store([x509.load_der_x509_certificate(der) for der in roots])
        for host in HOSTS:
            PolicyBuilder().store(store).build_server_verifier(x509.DNSName(host)).verify(cert, chain[1:])


def verify_live(host, expected, attempts=3):
    """A fresh, trusted TLS handshake must present the exact expected leaf."""
    for attempt in range(attempts):
        try:
            with socket.create_connection((host, 443), timeout=10) as conn:
                with ssl.create_default_context().wrap_socket(conn, server_hostname=host) as tls:
                    leaf = x509.load_der_x509_certificate(tls.getpeercert(binary_form=True))
            if fingerprint(leaf) == fingerprint(expected):
                print(f'{host} TLS verified, expires {leaf.not_valid_after_utc}, SHA256 {fingerprint(leaf)}')
                return
        except OSError:
            pass
        if attempt + 1 < attempts:
            time.sleep(10)
    raise RuntimeError(f'{host} CDN TLS verification failed')


@dataclass(frozen=True)
class Binding:
    cert: x509.Certificate
    cert_id: str
    region: str
    name: str


def binding(cdn, host):
    request = cdn_models.DescribeDomainCertificateInfoRequest(domain_name=host)
    info, = cdn.describe_domain_certificate_info(request).body.cert_infos.cert_info
    if info.server_certificate_status != 'on' or not info.cert_id:
        raise ValueError('Expected HTTPS with a reusable certificate ID')
    cert = x509.load_pem_x509_certificate(info.server_certificate.encode())
    check_names(cert)
    return Binding(cert, info.cert_id, info.cert_region or 'cn-hangzhou', info.cert_name)


def set_certificate(cdn, host, **fields):
    # The generated SetCdnDomainSSLCertificate wrapper puts SSLPri in the URL.
    # Use the SDK's signed HTTPS form body instead. Never print the request.
    params = api.Params(action='SetCdnDomainSSLCertificate', version='2018-05-10',
                        protocol='HTTPS', pathname='/', method='POST', auth_type='AK',
                        style='RPC', req_body_type='formData', body_type='json')
    request = api.OpenApiRequest(body=dict(DomainName=host, SSLProtocol='on', **fields))
    cdn.call_api(params, request, RuntimeOptions(autoretry=False))


def bind_existing(cdn, host, target):
    set_certificate(cdn, host, CertType='cas', CertId=target.cert_id, CertRegion=target.region)


def wait_for_deploy(cdn, host, expected):
    for _ in range(24):
        current = binding(cdn, host)
        if fingerprint(current.cert) == fingerprint(expected):
            verify_live(host, expected, attempts=24)
            return current
        time.sleep(5)
    raise RuntimeError(f'{host} did not accept the new certificate')


def upload(cdn, host, chain, key):
    cert = chain[0]
    name = 'amazingindex-le-' + fingerprint(cert)[:20]
    fullchain = b''.join(x.public_bytes(PEM) for x in chain)
    private = key.private_bytes(PEM, serialization.PrivateFormat.TraditionalOpenSSL,
                                serialization.NoEncryption())
    set_certificate(cdn, host, CertType='upload', CertName=name,
                    SSLPub=fullchain.decode(), SSLPri=private.decode())


def publish(bucket, stack, host, path, value):
    if host not in HOSTS or not re.fullmatch(r'/\.well-known/acme-challenge/[A-Za-z0-9_-]+', path):
        raise ValueError('Unexpected challenge path')
    key = path[1:]
    bucket.put_object(oss.PutObjectRequest(bucket=BUCKET, key=key, body=value,
                                          content_type='text/plain', cache_control='no-store',
                                          forbid_overwrite=True))
    stack.callback(bucket.delete_object, oss.DeleteObjectRequest(bucket=BUCKET, key=key))
    with urlopen('http://' + host + path, timeout=25) as response:
        if response.status != 200 or response.read(len(value) + 1) != value:
            raise RuntimeError(f'{host} returned the wrong HTTP-01 challenge')
    print(f'{host} HTTP-01 path verified')


def issue(staging):
    print('Starting ACME order on', 'staging' if staging else 'production')
    config = oss.config.load_default()
    config.region = 'cn-hangzhou'
    config.credentials_provider = oss.credentials.EnvironmentVariableCredentialsProvider()
    bucket = oss.Client(config)
    # Ephemeral runner: the ACME account key and the distinct certificate key stay in RAM.
    account = josepy.JWKRSA(key=rsa.generate_private_key(65537, 2048))
    net = client.ClientNetwork(account, timeout=30)
    directory = client.ClientV2.get_directory(STAGING if staging else PRODUCTION, net)
    acme = client.ClientV2(directory, net)
    acme.new_account(messages.NewRegistration.from_data(terms_of_service_agreed=True))
    key = rsa.generate_private_key(65537, 2048)
    csr = (x509.CertificateSigningRequestBuilder()
           .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, HOSTS[0])]))
           .add_extension(x509.SubjectAlternativeName([x509.DNSName(h) for h in HOSTS]), False)
           .sign(key, hashes.SHA256()))
    order = acme.new_order(csr.public_bytes(PEM))
    with ExitStack() as cleanup:
        for auth in order.authorizations:
            if auth.body.status == messages.STATUS_VALID:
                continue
            challenge = next(c for c in auth.body.challenges if isinstance(c.chall, challenges.HTTP01))
            answer, value = challenge.response_and_validation(account)
            publish(bucket, cleanup, auth.body.identifier.value, challenge.chall.path, value.encode())
            acme.answer_challenge(challenge, answer)
        finalized = acme.poll_and_finalize(order, deadline=datetime.now() + timedelta(minutes=4))
    print('HTTP-01 challenge objects deleted')
    chain = x509.load_pem_x509_certificates(finalized.fullchain_pem.encode())
    validate(chain, key, staging)
    print(f'Validated {"staging" if staging else "production"} certificate {fingerprint(chain[0])}')
    return chain, key


def renew(cdn, mode):
    apex = HOSTS[0]
    current = {h: binding(cdn, h) for h in HOSTS}
    newest = max(current.values(), key=lambda b: b.cert.not_valid_after_utc)
    now = datetime.now(timezone.utc)
    print(f'Latest CDN certificate expires {newest.cert.not_valid_after_utc}')
    if mode == 'staging':
        issue(staging=True)
        print('Staging only. No CDN changes.')
        return

    if mode == 'rotate' or due(newest.cert, now):
        chain, key = issue(staging=False)
        if chain[0].not_valid_after_utc <= newest.cert.not_valid_after_utc:
            raise ValueError('Refusing to shorten certificate lifetime')
        print(f'Uploading the new certificate to {apex}')
        upload(cdn, apex, chain, key)
        newest = wait_for_deploy(cdn, apex, chain[0])
        current[apex] = newest
    else:
        print('Outside renewal window. No production order needed.')
        for host, active in current.items():
            if fingerprint(active.cert) == fingerprint(newest.cert):
                verify_live(host, newest.cert)

    # If a run stopped between domains, reuse the verified newer binding.
    for host, active in current.items():
        if fingerprint(active.cert) != fingerprint(newest.cert):
            if not newest.name.startswith('amazingindex-le-'):
                raise RuntimeError('Unexpected certificate owner, review CDN bindings')
            print(f'Binding the verified certificate to {host}')
            bind_existing(cdn, host, newest)
            wait_for_deploy(cdn, host, newest.cert)
    print('Both CDN domains verified')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--mode', choices=('auto', 'staging', 'rotate'), default='auto')
    args = parser.parse_args()
    logging.disable(logging.CRITICAL)
    cdn = Client(api.Config(access_key_id=os.environ['OSS_ACCESS_KEY_ID'],
                            access_key_secret=os.environ['OSS_ACCESS_KEY_SECRET'],
                            endpoint='cdn.aliyuncs.com', connect_timeout=10000, read_timeout=30000))
    renew(cdn, args.mode)


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        # Do not log SDK exceptions or request data, even when GitHub debug logging is on.
        code = str(getattr(exc, 'code', ''))
        if not re.fullmatch(r'[a-zA-Z0-9.:-]{1,100}', code):
            code = ''
        trace = exc.__traceback__
        while trace.tb_next and trace.tb_next.tb_frame.f_code.co_filename == __file__:
            trace = trace.tb_next
        location = f'{trace.tb_frame.f_code.co_name} line {trace.tb_lineno}'
        print(f'::error::HTTPS renewal failed at {location} ({type(exc).__name__} {code})',
              file=sys.stderr)
        sys.exit(1)
