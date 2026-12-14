"""Check the public CDN endpoints without OSS, cloud credentials or the renewal SDK."""
import argparse
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import os
import socket
import ssl
import time

HOSTS = ('amazingindex.com', 'www.amazingindex.com')
BEIJING = timezone(timedelta(hours=8))
RENEW = 'https://github.com/dooocs/ahaIndex2/actions/workflows/renew-https.yml'


@dataclass(frozen=True)
class Report:
    message: str
    key: str = ''


def inspect_expiry(host, expires, fingerprint, now):
    remaining = expires - now
    days = next((d for d in (0, 3, 7, 15) if remaining <= timedelta(days=d)), None)
    when = expires.astimezone(BEIJING).strftime('%Y-%m-%d %H:%M:%S')
    label = f'{host} · 北京时间 {when} 到期 · SHA-256 {fingerprint[:16]}'
    if days is None:
        return Report(f'正常 · {label}')
    severity = '已过期' if days == 0 else f'剩余不超过 {days} 天'
    return Report(f'{severity} · {label}', f'{host}-{fingerprint}-{days}')


def fetch_leaf(host):
    context = ssl.create_default_context()
    with socket.create_connection((host, 443), timeout=10) as conn:
        with context.wrap_socket(conn, server_hostname=host) as tls:
            expiry = ssl.cert_time_to_seconds(tls.getpeercert()['notAfter'])
            fingerprint = hashlib.sha256(tls.getpeercert(binary_form=True)).hexdigest()
            return datetime.fromtimestamp(expiry, timezone.utc), fingerprint


def check(host, now):
    # Do not follow redirects. Each hostname needs its own trusted handshake.
    for attempt in range(3):
        try:
            expires, fingerprint = fetch_leaf(host)
            return inspect_expiry(host, expires, fingerprint, now)
        except ssl.SSLCertVerificationError as exc:
            reason = '证书已过期' if exc.verify_code == 10 else '证书链或域名校验失败'
        except OSError:
            reason = '无法完成 HTTPS 握手，需排查网络或 CDN'
        if attempt < 2:
            time.sleep(5)
    return Report(f'{host} · {reason}（已尝试 3 次）', f'{host}-failed-{now.astimezone(BEIJING).date()}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('host', choices=HOSTS)
    parser.add_argument('--drill', action='store_true', help='Exercise the 7-day alert with isolated state')
    args = parser.parse_args()
    now = datetime.now(timezone.utc)
    report = check(args.host, now)
    print(report.message)
    if args.drill:
        if report.key:
            raise SystemExit('Live endpoint needs attention. Stop the drill.')
        report = inspect_expiry(args.host, now + timedelta(days=7), 'demo', now)
        report = Report('演练 · ' + report.message, 'drill-' + report.key)
        print(report.message)
    if 'GITHUB_STEP_SUMMARY' in os.environ:
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as out:
            print(f'### {report.message}\n\n[检查续签记录或手动恢复]({RENEW})', file=out)
    if 'GITHUB_OUTPUT' in os.environ:
        # The workflow suppresses duplicate alerts before it chooses the job result.
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as out:
            print(f'key={report.key}\nmessage={report.message}', file=out)
    elif report.key and not args.drill:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
