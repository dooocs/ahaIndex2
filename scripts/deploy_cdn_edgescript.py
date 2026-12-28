"""Deploy, dry-run, or roll back Alibaba Cloud CDN EdgeScript SEO routes.

Reads src/data/seo-article-routes.json and manages a single named edge_function
rule (`seo_article_routes`) on www.amazingindex.com:
  - 301 redirects for migrated legacy /article/<pid> URLs (verified 200 live first)
  - 200 passthrough for kept /article/<pid> URLs awaiting blog migration
  - 410 Gone + X-Robots-Tag: noindex for retired /article/* and /daily* URLs

Modes:
  --mode dry-run   Validate targets, compile/stage in Alibaba Cloud CDN staging,
                   and immediately roll back staging. Never touches production.
  --mode publish   Validate targets, stage, publish to production, refresh CDN
                   caches for /article/ and /daily/, and verify live responses.
  --mode rollback  Delete the named production edge_function rule and refresh
                   CDN caches.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

DEFAULT_HOST = 'www.amazingindex.com'
DEFAULT_SITE = 'https://www.amazingindex.com'
DEFAULT_ROUTES_PATH = Path(__file__).resolve().parents[1] / 'src' / 'data' / 'seo-article-routes.json'
RULE_NAME = 'seo_article_routes'
PID_RE = re.compile(r'^[A-Za-z0-9_-]+$')
TARGET_RE = re.compile(r'^/[A-Za-z0-9/_-]+$')
BLOG_PATH_RE = re.compile(r'^/blog/[0-9]{4}/[A-Za-z0-9_-]+$')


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


def load_routes(path: Path = DEFAULT_ROUTES_PATH) -> dict[str, Any]:
    raw = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(raw, dict):
        raise ValueError('Route config must be a JSON object')

    keep_articles: list[str] = []
    seen_keep: set[str] = set()
    for pid in raw.get('keep_articles') or []:
        if not isinstance(pid, str) or not PID_RE.match(pid):
            raise ValueError(f'Invalid keep_articles PID: {pid!r}')
        if pid not in seen_keep:
            seen_keep.add(pid)
            keep_articles.append(pid)

    redirects: dict[str, str] = {}
    for pid, target in (raw.get('redirects') or {}).items():
        if not isinstance(pid, str) or not PID_RE.match(pid):
            raise ValueError(f'Invalid redirect PID: {pid!r}')
        if not isinstance(target, str) or not TARGET_RE.match(target):
            raise ValueError(f'Invalid redirect target for {pid}: {target!r}')
        redirects[pid] = target

    path_redirects: dict[str, str] = {}
    for src, target in (raw.get('path_redirects') or {}).items():
        if not isinstance(src, str) or not BLOG_PATH_RE.match(src):
            raise ValueError(f'Invalid path_redirect source: {src!r}')
        if not isinstance(target, str) or not TARGET_RE.match(target):
            raise ValueError(f'Invalid path_redirect target for {src}: {target!r}')
        if src == target:
            raise ValueError(f'Self-redirect not allowed for {src!r}')
        path_redirects[src] = target

    return {
        'version': int(raw.get('version', 1)),
        'retire_unlisted_articles': bool(raw.get('retire_unlisted_articles', False)),
        'retire_daily_archives': bool(raw.get('retire_daily_archives', False)),
        'keep_articles': keep_articles,
        'redirects': redirects,
        'path_redirects': path_redirects,
    }


def build_edgescript(routes: dict[str, Any]) -> str:
    retire_unlisted = bool(routes.get('retire_unlisted_articles'))
    retire_daily = bool(routes.get('retire_daily_archives'))
    redirects: dict[str, str] = dict(routes.get('redirects') or {})
    path_redirects: dict[str, str] = dict(routes.get('path_redirects') or {})
    keep_only = [pid for pid in (routes.get('keep_articles') or []) if pid not in redirects]

    if not retire_unlisted and not retire_daily and not redirects and not path_redirects:
        raise ValueError('Refusing to build an empty EdgeScript with no active rules')

    blocks: list[str] = []

    if redirects or retire_unlisted:
        lines: list[str] = [
            "if match_re($uri, '^/article(?:/.*)?$') {",
            "  pcs = capture_re($uri, '^/article/([A-Za-z0-9_-]+)(?:/index\\.html|/)?$')",
            '  pid = get(pcs, 1)',
        ]
        if retire_unlisted:
            lines.append("  keep = '0'")
        if redirects or (retire_unlisted and keep_only):
            lines.append('  if pid {')
            if redirects:
                redirect_entries = ',\n      '.join(
                    f"'{pid}'='{redirects[pid]}'" for pid in sorted(redirects)
                )
                lines.extend([
                    '    r = [',
                    f'      {redirect_entries}',
                    '    ]',
                    '    dst = get(r, pid)',
                    '    if dst {',
                    *(["      keep = '1'"] if retire_unlisted else []),
                    "      rewrite(dst, 'enhance_redirect', 301)",
                    '    }',
                ])
            if retire_unlisted and keep_only:
                keep_entries = ',\n      '.join(f"'{pid}'='1'" for pid in keep_only)
                lines.extend([
                    '    k = [',
                    f'      {keep_entries}',
                    '    ]',
                    '    if get(k, pid) {',
                    "      keep = '1'",
                    '    }',
                ])
            lines.append('  }')
        if retire_unlisted:
            lines.extend([
                "  if ne(keep, '1') {",
                "    add_rsp_header('X-Robots-Tag', 'noindex')",
                '    exit(410)',
                '  }',
            ])
        lines.append('}')
        blocks.append('\n'.join(lines))

    if path_redirects:
        blog_entries = ',\n      '.join(
            f"'{src}'='{path_redirects[src]}'" for src in sorted(path_redirects)
        )
        blocks.append('\n'.join([
            "if match_re($uri, '^/blog/[0-9]{4}/[A-Za-z0-9_-]+(?:/index\\.html|/)?$') {",
            "  bpcs = capture_re($uri, '^(/blog/[0-9]{4}/[A-Za-z0-9_-]+)(?:/index\\.html|/)?$')",
            '  bpath = get(bpcs, 1)',
            '  if bpath {',
            '    br = [',
            f'      {blog_entries}',
            '    ]',
            '    bdst = get(br, bpath)',
            '    if bdst {',
            "      rewrite(bdst, 'enhance_redirect', 301)",
            '    }',
            '  }',
            '}',
        ]))

    if retire_daily:
        blocks.append('\n'.join([
            "if match_re($uri, '^/daily(?:/.*)?$') {",
            "  add_rsp_header('X-Robots-Tag', 'noindex')",
            '  exit(410)',
            '}',
        ]))

    return '\n'.join(blocks) + '\n'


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


def find_named_edge_rule(configs_body: dict[str, Any], name: str = RULE_NAME) -> dict[str, Any] | None:
    configs = ((configs_body.get('DomainConfigs') or {}).get('DomainConfig')) or []
    for item in configs:
        if not isinstance(item, dict) or item.get('FunctionName') != 'edge_function':
            continue
        args = _extract_args(item)
        if args.get('name') == name:
            return {
                'config_id': item.get('ConfigId'),
                'status': item.get('Status'),
                'name': args.get('name', ''),
                'rule_bytes': len(args.get('rule', '').encode('utf-8')),
            }
    return None


def count_staging_configs(staging_body: dict[str, Any]) -> int:
    configs = staging_body.get('DomainConfigs') or []
    if isinstance(configs, dict):
        configs = configs.get('DomainConfig') or []
    return len(configs) if isinstance(configs, list) else 0


def edge_function_payload(
    rule_code: str,
    *,
    name: str = RULE_NAME,
    config_id: int | str | None = None,
) -> str:
    fn: dict[str, Any] = {
        'functionName': 'edge_function',
        'functionArgs': [
            {'argName': 'rule', 'argValue': rule_code},
            {'argName': 'pri', 'argValue': '100'},
            {'argName': 'enable', 'argValue': 'on'},
            {'argName': 'pos', 'argValue': 'head'},
            {'argName': 'brk', 'argValue': 'off'},
            {'argName': 'name', 'argValue': name},
        ],
    }
    if config_id is not None and str(config_id).strip():
        fn['configId'] = int(config_id) if str(config_id).isdigit() else str(config_id)
    return json.dumps([fn], separators=(',', ':'))


def http_get_no_redirect(url: str, timeout: float = 15.0) -> tuple[int, dict[str, str]]:
    import requests

    resp = requests.get(
        url,
        allow_redirects=False,
        timeout=timeout,
        headers={'User-Agent': 'AmazingIndex-SEO-Verifier/1.0'},
    )
    return resp.status_code, {k.lower(): v for k, v in resp.headers.items()}


def preflight_redirect_targets(
    redirects: dict[str, str],
    *,
    site: str = DEFAULT_SITE,
    fetcher=http_get_no_redirect,
) -> dict[str, Any]:
    targets = sorted(set(redirects.values()))
    checked: list[dict[str, Any]] = []
    failures: list[dict[str, Any]] = []
    for target in targets:
        url = f'{site.rstrip("/")}{target}'
        status, _ = fetcher(url)
        entry = {'target': target, 'status': status}
        checked.append(entry)
        if status != 200:
            failures.append(entry)
    if failures:
        raise RuntimeError(f'Redirect target preflight failed (non-200): {failures}')
    return {'checked_count': len(checked), 'all_200': True}


def refresh_cdn_directories(
    cdn: Any,
    site: str = DEFAULT_SITE,
    *,
    include_blog: bool = False,
) -> dict[str, Any]:
    base = site.rstrip('/')
    prefixes = ['/article/', '/daily/']
    if include_blog:
        prefixes.append('/blog/')
    paths = '\n'.join(f'{base}{prefix}' for prefix in prefixes)
    res = call_cdn_api(
        cdn,
        'RefreshObjectCaches',
        {'ObjectPath': paths, 'ObjectType': 'Directory'},
    )
    return {'refreshed_prefixes': prefixes, 'task_id_present': bool(res.get('RefreshTaskId'))}


def verify_live_routes(
    routes: dict[str, Any],
    *,
    site: str = DEFAULT_SITE,
    fetcher=http_get_no_redirect,
    max_attempts: int = 8,
    retry_delay: float = 15.0,
    sleeper=time.sleep,
) -> dict[str, Any]:
    base = site.rstrip('/')
    redirects: dict[str, str] = dict(routes.get('redirects') or {})
    path_redirects: dict[str, str] = dict(routes.get('path_redirects') or {})
    keep_only = [pid for pid in (routes.get('keep_articles') or []) if pid not in redirects]

    checks: list[dict[str, Any]] = [
        {'path': '/', 'expect': 200},
        {'path': '/blog', 'expect': 200},
        {'path': '/sitemap.xml', 'expect': 200},
        {'path': '/robots.txt', 'expect': 200},
    ]
    for pid in keep_only[:3]:
        checks.append({'path': f'/article/{pid}', 'expect': 200})

    if routes.get('retire_unlisted_articles'):
        checks.append({'path': '/article/retired-seo-check-410', 'expect': 410, 'expect_noindex': True})
        checks.append({'path': '/article/retired-seo-check-410/', 'expect': 410, 'expect_noindex': True})

    if routes.get('retire_daily_archives'):
        checks.append({'path': '/daily', 'expect': 410, 'expect_noindex': True})
        checks.append({'path': '/daily/2026-10-07', 'expect': 410, 'expect_noindex': True})

    for pid in sorted(redirects):
        checks.append({
            'path': f'/article/{pid}',
            'expect': 301,
            'expect_location': f'{base}{redirects[pid]}',
        })

    for src in sorted(path_redirects):
        checks.append({
            'path': src,
            'expect': 301,
            'expect_location': f'{base}{path_redirects[src]}',
        })

    last_results: list[dict[str, Any]] = []
    for attempt in range(1, max_attempts + 1):
        results: list[dict[str, Any]] = []
        all_ok = True
        for spec in checks:
            url = f'{base}{spec["path"]}'
            try:
                status, headers = fetcher(url)
            except Exception as exc:
                results.append({'path': spec['path'], 'ok': False, 'error': str(exc)[:120]})
                all_ok = False
                continue

            ok = status == spec['expect']
            entry: dict[str, Any] = {'path': spec['path'], 'status': status, 'expect': spec['expect']}

            if spec.get('expect_noindex'):
                robots_tag = headers.get('x-robots-tag', '')
                has_noindex = 'noindex' in robots_tag.lower()
                entry['x_robots_tag'] = robots_tag
                ok = ok and has_noindex

            if spec.get('expect_location'):
                raw_loc = headers.get('location', '')
                resolved_loc = urljoin(url, raw_loc).rstrip('/') if raw_loc else ''
                expected_loc = spec['expect_location'].rstrip('/')
                entry['location'] = raw_loc
                ok = ok and (resolved_loc == expected_loc)

            entry['ok'] = ok
            results.append(entry)
            if not ok:
                all_ok = False

        last_results = results
        if all_ok:
            return {'passed': True, 'attempts': attempt, 'checks': results}
        if attempt < max_attempts:
            sleeper(retry_delay)

    return {'passed': False, 'attempts': max_attempts, 'checks': last_results}


def deploy(
    cdn: Any,
    routes: dict[str, Any],
    *,
    mode: str,
    host: str = DEFAULT_HOST,
    site: str = DEFAULT_SITE,
    fetcher=http_get_no_redirect,
    sleeper=time.sleep,
    verify_attempts: int = 8,
    verify_delay: float = 15.0,
) -> dict[str, Any]:
    if mode not in ('dry-run', 'publish', 'rollback'):
        raise ValueError(f'Unsupported mode: {mode}')

    configs_body = call_cdn_api(cdn, 'DescribeCdnDomainConfigs', {'DomainName': host, 'FunctionNames': 'edge_function'})
    existing = find_named_edge_rule(configs_body, RULE_NAME)

    staging_body = call_cdn_api(cdn, 'DescribeCdnDomainStagingConfig', {'DomainName': host, 'FunctionNames': 'edge_function'})
    staging_count = count_staging_configs(staging_body)

    if mode == 'rollback':
        report: dict[str, Any] = {
            'mode': mode,
            'host': host,
            'rule_name': RULE_NAME,
            'existing_rule_found': existing is not None,
            'deleted': False,
        }
        if staging_count > 0:
            call_cdn_api(cdn, 'RollbackStagingConfig', {'DomainName': host})
            report['staging_rolled_back'] = True
        if existing and existing.get('config_id') is not None:
            call_cdn_api(
                cdn,
                'DeleteSpecificConfig',
                {'DomainName': host, 'ConfigId': str(existing['config_id'])},
            )
            report['deleted'] = True
            report['cache_refresh'] = refresh_cdn_directories(
        cdn,
        site=site,
        include_blog=bool(routes.get('path_redirects')),
    )
        return report

    if staging_count > 0:
        raise RuntimeError(f'Staging environment on {host} already has {staging_count} pending config(s); refusing to overwrite')

    all_redirects = {**routes['redirects'], **(routes.get('path_redirects') or {})}
    preflight = preflight_redirect_targets(all_redirects, site=site, fetcher=fetcher)
    script = build_edgescript(routes)
    # Staging environment starts empty, so never pass a production configId to
    # SetCdnDomainStagingConfig (Aliyun CDN rejects unknown staging IDs with
    # InvalidConfigId). Use staging to compile/validate the DSL first, then
    # promote new rules or atomically update existing production rules in place
    # via BatchSetCdnDomainConfig with the production configId.
    staging_payload = edge_function_payload(script, name=RULE_NAME, config_id=None)
    update_payload = (
        edge_function_payload(script, name=RULE_NAME, config_id=existing['config_id'])
        if existing and existing.get('config_id') is not None
        else None
    )

    report = {
        'mode': mode,
        'host': host,
        'rule_name': RULE_NAME,
        'updating_existing_rule': existing is not None,
        'keep_articles_count': len([p for p in routes['keep_articles'] if p not in routes['redirects']]),
        'redirects_count': len(routes['redirects']),
        'path_redirects_count': len(routes.get('path_redirects') or {}),
        'retire_unlisted_articles': routes['retire_unlisted_articles'],
        'retire_daily_archives': routes['retire_daily_archives'],
        'script_bytes': len(script.encode('utf-8')),
        'preflight': preflight,
        'staged': False,
        'published': False,
    }

    if mode == 'dry-run':
        try:
            call_cdn_api(cdn, 'SetCdnDomainStagingConfig', {'DomainName': host, 'Functions': staging_payload})
            report['staged'] = True
        finally:
            if report['staged']:
                call_cdn_api(cdn, 'RollbackStagingConfig', {'DomainName': host})
                report['rolled_back'] = True
        after = call_cdn_api(cdn, 'DescribeCdnDomainStagingConfig', {'DomainName': host, 'FunctionNames': 'edge_function'})
        report['staging_after_rollback'] = count_staging_configs(after)
        return report

    # mode == 'publish'
    try:
        call_cdn_api(cdn, 'SetCdnDomainStagingConfig', {'DomainName': host, 'Functions': staging_payload})
        report['staged'] = True
        if update_payload is not None:
            # Staging compile succeeded; clear staging and wait briefly if CDN is
            # still finishing the rollback transition before updating production.
            call_cdn_api(cdn, 'RollbackStagingConfig', {'DomainName': host})
            report['rolled_back'] = True
            for attempt in range(1, 10):
                try:
                    call_cdn_api(cdn, 'BatchSetCdnDomainConfig', {'DomainNames': host, 'Functions': update_payload})
                    break
                except Exception as exc:
                    msg = str(exc)
                    if attempt < 9 and ('ServiceBusy' in msg or 'is configuring' in msg):
                        sleeper(5.0)
                        continue
                    raise
            report['updated_in_place'] = True
        else:
            call_cdn_api(cdn, 'PublishStagingConfigToProduction', {'DomainName': host})
        report['published'] = True
    except Exception:
        if report['staged'] and not report.get('rolled_back') and not report['published']:
            try:
                call_cdn_api(cdn, 'RollbackStagingConfig', {'DomainName': host})
                report['rolled_back_on_error'] = True
            except Exception:
                report['rolled_back_on_error'] = False
        raise

    report['cache_refresh'] = refresh_cdn_directories(
        cdn,
        site=site,
        include_blog=bool(routes.get('path_redirects')),
    )
    report['live_verification'] = verify_live_routes(
        routes,
        site=site,
        fetcher=fetcher,
        max_attempts=verify_attempts,
        retry_delay=verify_delay,
        sleeper=sleeper,
    )
    return report


def format_github_annotation(level: str, title: str, message: str) -> str:
    escaped = message.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
    return f'::{level} title={title}::{escaped}'


def format_github_notice(title: str, payload: dict[str, Any]) -> str:
    compact = json.dumps(payload, separators=(',', ':'), ensure_ascii=False)
    return format_github_annotation('notice', title, compact)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='Deploy Alibaba Cloud CDN EdgeScript SEO routes.')
    parser.add_argument('--mode', choices=('dry-run', 'publish', 'rollback'), required=True)
    parser.add_argument('--routes', type=Path, default=DEFAULT_ROUTES_PATH)
    parser.add_argument('--host', default=DEFAULT_HOST)
    parser.add_argument('--site', default=DEFAULT_SITE)
    parser.add_argument('--github-notice', action='store_true')
    args = parser.parse_args(argv)

    routes = load_routes(args.routes)
    cdn = make_client()
    try:
        report = deploy(cdn, routes, mode=args.mode, host=args.host, site=args.site)
    except Exception as exc:
        if args.github_notice:
            print(format_github_annotation('error', 'cdn-edgescript-error', f'{type(exc).__name__}: {exc}'))
        raise
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if args.github_notice:
        print(format_github_notice('cdn-edgescript-deploy', report))
    if args.mode == 'publish' and not (report.get('live_verification') or {}).get('passed'):
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
