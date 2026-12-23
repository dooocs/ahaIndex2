"""Probe Alibaba Cloud CDN EdgeScript capabilities and permissions safely.

Default mode is strictly read-only across amazingindex.com and www.amazingindex.com.
With --test-staging, compiles and stages a synthetic EdgeScript rule on
www.amazingindex.com ONLY when staging has no pending configs, then unconditionally
rolls back staging in a finally block. Never publishes to production.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter
from typing import Any

HOSTS = ('www.amazingindex.com', 'amazingindex.com')
STAGING_TEST_HOST = 'www.amazingindex.com'
PROBE_PREFIX = '/__edgescript_probe_only__/article/'
SAFE_REDIRECT_FUNCS = {
    'edge_function',
    'https_force',
    'http_force',
    'host_redirect',
    'url_redirect',
    'aliauth',
    'status_code_ttl',
    'set_resp_header',
    'referer_white_list_set',
    'referer_black_list_set',
}


def make_client():
    from alibabacloud_cdn20180510.client import Client
    from alibabacloud_tea_openapi import models as open_api_models

    key_id = os.environ.get('ALIBABA_CLOUD_ACCESS_KEY_ID') or os.environ['OSS_ACCESS_KEY_ID']
    secret = os.environ.get('ALIBABA_CLOUD_ACCESS_KEY_SECRET') or os.environ['OSS_ACCESS_KEY_SECRET']
    return Client(
        open_api_models.Config(
            access_key_id=key_id,
            access_key_secret=secret,
            endpoint='cdn.aliyuncs.com',
            connect_timeout=10000,
            read_timeout=30000,
        )
    )


def call_cdn_api(cdn: Any, action: str, body: dict[str, Any]) -> dict[str, Any]:
    from alibabacloud_tea_openapi import models as api
    from alibabacloud_tea_util.models import RuntimeOptions

    params = api.Params(
        action=action,
        version='2018-05-10',
        protocol='HTTPS',
        pathname='/',
        method='POST',
        auth_type='AK',
        style='RPC',
        req_body_type='formData',
        body_type='json',
    )
    request = api.OpenApiRequest(body=body)
    response = cdn.call_api(params, request, RuntimeOptions(autoretry=False))
    if isinstance(response, dict):
        return response.get('body', response)
    return {}


def error_summary(exc: Exception) -> dict[str, str]:
    code = getattr(exc, 'code', None) or type(exc).__name__
    message = getattr(exc, 'message', None) or str(exc)
    # Keep error messages bounded and free of request payloads.
    first_line = str(message).splitlines()[0][:240] if message else ''
    return {'error_code': str(code), 'error_message': first_line}


def _extract_args(item: dict[str, Any]) -> dict[str, str]:
    raw = item.get('FunctionArgs')
    if isinstance(raw, dict):
        raw = raw.get('FunctionArg', [])
    if not isinstance(raw, list):
        return {}
    result: dict[str, str] = {}
    for entry in raw:
        if isinstance(entry, dict) and 'ArgName' in entry:
            result[str(entry['ArgName'])] = str(entry.get('ArgValue', ''))
    return result


def summarize_domain_detail(body: dict[str, Any]) -> dict[str, Any]:
    model = body.get('GetDomainDetailModel') or {}
    sources_raw = (model.get('SourceModels') or {}).get('SourceModel') or []
    source_types = sorted({str(s.get('Type', '')) for s in sources_raw if isinstance(s, dict) and s.get('Type')})
    return {
        'cdn_type': model.get('CdnType'),
        'domain_status': model.get('DomainStatus'),
        'scope': model.get('Scope'),
        'https_status': model.get('ServerCertificateStatus'),
        'source_types': source_types,
    }


def summarize_domain_configs(body: dict[str, Any]) -> dict[str, Any]:
    configs = ((body.get('DomainConfigs') or {}).get('DomainConfig')) or []
    counts: Counter[str] = Counter()
    edge_rules: list[dict[str, Any]] = []
    redirect_flags: dict[str, list[dict[str, Any]]] = {}
    for item in configs:
        if not isinstance(item, dict):
            continue
        fn = str(item.get('FunctionName') or '')
        if not fn:
            continue
        counts[fn] += 1
        args = _extract_args(item)
        if fn == 'edge_function':
            rule_text = args.get('rule', '')
            edge_rules.append({
                'config_id_present': bool(item.get('ConfigId')),
                'status': item.get('Status'),
                'name': args.get('name', ''),
                'pos': args.get('pos', ''),
                'pri': args.get('pri', ''),
                'enable': args.get('enable', ''),
                'brk': args.get('brk', ''),
                'grammar': args.get('grammar', ''),
                'rule_bytes': len(rule_text.encode('utf-8')),
            })
        elif fn in ('https_force', 'http_force', 'host_redirect', 'url_redirect', 'status_code_ttl'):
            # Summarize non-sensitive keys only.
            safe_args = {k: v for k, v in args.items() if k in ('enable', 'code', 'status_code', 'ttl', 'type')}
            redirect_flags.setdefault(fn, []).append({
                'status': item.get('Status'),
                'args': safe_args,
            })
    return {
        'total_configs': sum(counts.values()),
        'function_counts': dict(sorted(counts.items())),
        'edge_function_count': counts.get('edge_function', 0),
        'edge_functions': edge_rules,
        'redirect_and_status_configs': redirect_flags,
    }


def summarize_staging_configs(body: dict[str, Any]) -> dict[str, Any]:
    configs = body.get('DomainConfigs') or []
    if isinstance(configs, dict):
        configs = configs.get('DomainConfig') or []
    names = sorted({
        str(item.get('FunctionName'))
        for item in configs
        if isinstance(item, dict) and item.get('FunctionName')
    })
    return {
        'staging_config_count': len(configs),
        'staging_functions': names,
    }


def build_synthetic_edgescript(entry_count: int) -> str:
    if entry_count < 0 or entry_count > 500:
        raise ValueError('entry_count must be between 0 and 500')
    if entry_count == 0:
        return (
            f"if eq($uri, '{PROBE_PREFIX}gone') {{\n"
            "  exit(410)\n"
            "}\n"
        )
    entries = [
        f"'{i:032x}'='/blog/2026/probe-sample-{i:03d}'"
        for i in range(1, entry_count + 1)
    ]
    mapping = ',\n      '.join(entries)
    return (
        f"if match_re($uri, '^{PROBE_PREFIX}') {{\n"
        f"  pcs = capture_re($uri, '^{PROBE_PREFIX}([A-Za-z0-9_-]+)(?:/index\\.html|/)?$')\n"
        "  pid = get(pcs, 1)\n"
        "  if pid {\n"
        "    m = [\n"
        f"      {mapping}\n"
        "    ]\n"
        "    dst = get(m, pid)\n"
        "    if dst {\n"
        "      rewrite(dst, 'enhance_redirect', 301)\n"
        "    }\n"
        "  }\n"
        "  exit(410)\n"
        "}\n"
    )


def build_minimal_301_edgescript() -> str:
    return (
        f"if eq($uri, '{PROBE_PREFIX}move') {{\n"
        "  rewrite('/blog/2026/probe-sample-001', 'enhance_redirect', 301)\n"
        "}\n"
        f"if eq($uri, '{PROBE_PREFIX}gone') {{\n"
        "  exit(410)\n"
        "}\n"
    )


def edge_function_payload(rule_code: str, name: str = 'seo_redirect_probe') -> str:
    return json.dumps([
        {
            'functionName': 'edge_function',
            'functionArgs': [
                {'argName': 'rule', 'argValue': rule_code},
                {'argName': 'pri', 'argValue': '999'},
                {'argName': 'enable', 'argValue': 'on'},
                {'argName': 'pos', 'argValue': 'head'},
                {'argName': 'brk', 'argValue': 'on'},
                {'argName': 'name', 'argValue': name},
            ],
        }
    ], separators=(',', ':'))


def run_staging_case(cdn: Any, host: str, label: str, rule_code: str) -> dict[str, Any]:
    result: dict[str, Any] = {
        'label': label,
        'script_bytes': len(rule_code.encode('utf-8')),
        'staged': False,
        'rolled_back': False,
    }
    try:
        call_cdn_api(
            cdn,
            'SetCdnDomainStagingConfig',
            {'DomainName': host, 'Functions': edge_function_payload(rule_code)},
        )
        result['staged'] = True
    except Exception as exc:
        result.update(error_summary(exc))
    finally:
        if result['staged']:
            try:
                call_cdn_api(cdn, 'RollbackStagingConfig', {'DomainName': host})
                result['rolled_back'] = True
            except Exception as rb_exc:
                result['rollback_error'] = error_summary(rb_exc)
    return result


def probe(cdn: Any, test_staging: bool = False, entry_count: int = 120) -> dict[str, Any]:
    report: dict[str, Any] = {'hosts': {}}
    staging_clear_for_test = False

    for host in HOSTS:
        host_report: dict[str, Any] = {}
        try:
            detail = call_cdn_api(cdn, 'DescribeCdnDomainDetail', {'DomainName': host})
            host_report['detail'] = summarize_domain_detail(detail)
        except Exception as exc:
            host_report['detail'] = error_summary(exc)

        try:
            configs = call_cdn_api(cdn, 'DescribeCdnDomainConfigs', {'DomainName': host})
            host_report['configs'] = summarize_domain_configs(configs)
        except Exception as exc:
            host_report['configs'] = error_summary(exc)

        try:
            staging = call_cdn_api(
                cdn,
                'DescribeCdnDomainStagingConfig',
                {'DomainName': host, 'FunctionNames': 'edge_function'},
            )
            staging_summary = summarize_staging_configs(staging)
            host_report['staging'] = staging_summary
            if host == STAGING_TEST_HOST and staging_summary['staging_config_count'] == 0:
                staging_clear_for_test = True
        except Exception as exc:
            host_report['staging'] = error_summary(exc)

        report['hosts'][host] = host_report

    if test_staging:
        if not staging_clear_for_test:
            report['staging_test'] = {
                'skipped': True,
                'reason': 'staging environment is non-empty or unreadable; refusing to touch staging',
            }
        else:
            cases: list[dict[str, Any]] = []
            full_case = run_staging_case(
                cdn,
                STAGING_TEST_HOST,
                f'dict_301_410_{entry_count}_entries',
                build_synthetic_edgescript(entry_count),
            )
            cases.append(full_case)
            if not full_case['staged']:
                # Distinguish size/dict limits from permissions or basic 301/410 syntax.
                minimal_case = run_staging_case(
                    cdn,
                    STAGING_TEST_HOST,
                    'minimal_301_410',
                    build_minimal_301_edgescript(),
                )
                cases.append(minimal_case)
                if not minimal_case['staged']:
                    gone_only = run_staging_case(
                        cdn,
                        STAGING_TEST_HOST,
                        'minimal_410_only',
                        build_synthetic_edgescript(0),
                    )
                    cases.append(gone_only)
            report['staging_test'] = {
                'host': STAGING_TEST_HOST,
                'cases': cases,
            }
            # Final readback check to confirm staging is clean after rollback.
            try:
                after = call_cdn_api(
                    cdn,
                    'DescribeCdnDomainStagingConfig',
                    {'DomainName': STAGING_TEST_HOST, 'FunctionNames': 'edge_function'},
                )
                report['staging_test']['after_rollback'] = summarize_staging_configs(after)
            except Exception as exc:
                report['staging_test']['after_rollback'] = error_summary(exc)

    return report


def format_github_notice(title: str, payload: dict[str, Any]) -> str:
    compact = json.dumps(payload, separators=(',', ':'), ensure_ascii=False)
    escaped = compact.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
    return f'::notice title={title}::{escaped}'


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='Probe Alibaba Cloud CDN EdgeScript support.')
    parser.add_argument('--test-staging', action='store_true', help='Dry-run compile in staging and immediately roll back.')
    parser.add_argument('--entry-count', type=int, default=120, help='Number of synthetic 301 entries for staging test.')
    parser.add_argument('--github-notice', action='store_true', help='Also emit compact sanitized JSON as a GitHub notice.')
    args = parser.parse_args(argv)

    cdn = make_client()
    report = probe(cdn, test_staging=args.test_staging, entry_count=args.entry_count)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if args.github_notice:
        print(format_github_notice('cdn-probe', report))
    # Fail workflow only if rollback failed after a staging write (leaves dirty staging).
    staging_cases = (report.get('staging_test') or {}).get('cases') or []
    if any(case.get('staged') and not case.get('rolled_back') for case in staging_cases):
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
