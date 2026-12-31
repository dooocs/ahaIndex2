import json
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))

import deploy_cdn_edgescript as mod


def make_fake_api(responses=None, fail_on=None):
    responses = dict(responses or {})
    fail_on = dict(fail_on or {})
    calls = []

    def fake_call(cdn, action, body):
        calls.append((action, dict(body)))
        if action in fail_on:
            raise fail_on[action]
        resp = responses.get(action, {})
        if callable(resp):
            resp = resp(body)
        return resp

    return fake_call, calls


class DeployCdnEdgeScriptTests(unittest.TestCase):
    def test_load_real_routes_file(self):
        routes = mod.load_routes()
        self.assertEqual(routes['version'], 1)
        self.assertTrue(routes['retire_unlisted_articles'])
        self.assertTrue(routes['retire_daily_archives'])
        self.assertEqual(len(routes['keep_articles']), 55)
        self.assertGreaterEqual(len(routes['redirects']), 24)
        self.assertGreaterEqual(len(routes['path_redirects']), 2)
        keep_set = set(routes['keep_articles'])
        for pid, target in routes['redirects'].items():
            self.assertIn(pid, keep_set)
            self.assertTrue(target.startswith('/blog/2026/'), f'Unexpected target: {target}')
        for src, target in routes['path_redirects'].items():
            self.assertTrue(src.startswith('/blog/2026/'), f'Unexpected path redirect source: {src}')
            self.assertTrue(target.startswith('/blog/2026/'), f'Unexpected path redirect target: {target}')

    def test_build_edgescript_410_and_keep_without_redirects(self):
        script = mod.build_edgescript({
            'retire_unlisted_articles': True,
            'retire_daily_archives': True,
            'keep_articles': ['pid_a', 'pid_b'],
            'redirects': {},
        })
        self.assertIn("if match_re($uri, '^/article(?:/.*)?$')", script)
        self.assertIn("'pid_a'='1'", script)
        self.assertIn("'pid_b'='1'", script)
        self.assertNotIn('enhance_redirect', script)
        self.assertIn("add_rsp_header('X-Robots-Tag', 'noindex')", script)
        self.assertIn('exit(410)', script)
        self.assertIn("if match_re($uri, '^/daily(?:/.*)?$')", script)

    def test_build_edgescript_with_redirects_removes_redirected_from_keep(self):
        script = mod.build_edgescript({
            'retire_unlisted_articles': True,
            'retire_daily_archives': True,
            'keep_articles': ['pid_keep', 'pid_moved'],
            'redirects': {'pid_moved': '/blog/2026/my-post'},
        })
        self.assertIn("'pid_moved'='/blog/2026/my-post'", script)
        self.assertIn("rewrite(dst, 'enhance_redirect', 301)", script)
        self.assertIn("'pid_keep'='1'", script)
        self.assertNotIn("'pid_moved'='1'", script)

    def test_build_edgescript_with_path_redirects(self):
        script = mod.build_edgescript({
            'retire_unlisted_articles': True,
            'retire_daily_archives': True,
            'keep_articles': ['pid_keep'],
            'redirects': {},
            'path_redirects': {
                '/blog/2026/visa-ok-guide-ai-united': '/blog/2026/us-apple-gift-card-guide',
            },
        })
        self.assertIn("if match_re($uri, '^/blog/[0-9]{4}/[A-Za-z0-9_-]+(?:/index\\.html|/)?$')", script)
        self.assertIn("'/blog/2026/visa-ok-guide-ai-united'='/blog/2026/us-apple-gift-card-guide'", script)
        self.assertIn("rewrite(bdst, 'enhance_redirect', 301)", script)

    def test_preflight_blocks_when_redirect_target_is_not_200(self):
        def fake_fetch(url):
            if url.endswith('/blog/2026/missing'):
                return 404, {}
            return 200, {}

        with self.assertRaises(RuntimeError):
            mod.preflight_redirect_targets(
                {'pid_1': '/blog/2026/live', 'pid_2': '/blog/2026/missing'},
                fetcher=fake_fetch,
            )

    def test_dry_run_stages_without_production_config_id_and_rolls_back(self):
        fake_call, calls = make_fake_api(responses={
            'DescribeCdnDomainConfigs': {
                'DomainConfigs': {
                    'DomainConfig': [{
                        'FunctionName': 'edge_function',
                        'ConfigId': 987654321,
                        'Status': 'success',
                        'FunctionArgs': {
                            'FunctionArg': [
                                {'ArgName': 'name', 'ArgValue': mod.RULE_NAME},
                                {'ArgName': 'rule', 'ArgValue': 'exit(410)'},
                            ]
                        },
                    }]
                }
            },
            'DescribeCdnDomainStagingConfig': {'DomainConfigs': []},
            'SetCdnDomainStagingConfig': {},
            'RollbackStagingConfig': {},
        })
        routes = {
            'retire_unlisted_articles': True,
            'retire_daily_archives': True,
            'keep_articles': ['pid_keep'],
            'redirects': {},
        }
        with mock.patch.object(mod, 'call_cdn_api', side_effect=fake_call):
            report = mod.deploy(object(), routes, mode='dry-run', fetcher=lambda u: (200, {}))
        self.assertTrue(report['staged'])
        self.assertTrue(report['rolled_back'])
        self.assertFalse(report['published'])
        self.assertTrue(report['updating_existing_rule'])
        actions = [a for a, _ in calls]
        self.assertIn('SetCdnDomainStagingConfig', actions)
        self.assertIn('RollbackStagingConfig', actions)
        self.assertNotIn('PublishStagingConfigToProduction', actions)
        self.assertNotIn('BatchSetCdnDomainConfig', actions)
        stage_body = dict(calls)['SetCdnDomainStagingConfig']
        fn = json.loads(stage_body['Functions'])[0]
        self.assertNotIn('configId', fn)
        self.assertNotIn('ConfigId', fn)

    def test_publish_updates_existing_rule_in_place_via_batch_set(self):
        batch_attempts = {'n': 0}

        def batch_response(_body):
            batch_attempts['n'] += 1
            if batch_attempts['n'] == 1:
                raise RuntimeError('ServiceBusy: The specified Domain is configuring, please retry later')
            return {}

        fake_call, calls = make_fake_api(responses={
            'DescribeCdnDomainConfigs': {
                'DomainConfigs': {
                    'DomainConfig': [{
                        'FunctionName': 'edge_function',
                        'ConfigId': 987654321,
                        'Status': 'success',
                        'FunctionArgs': {
                            'FunctionArg': [
                                {'ArgName': 'name', 'ArgValue': mod.RULE_NAME},
                                {'ArgName': 'rule', 'ArgValue': 'exit(410)'},
                            ]
                        },
                    }]
                }
            },
            'DescribeCdnDomainStagingConfig': {'DomainConfigs': []},
            'SetCdnDomainStagingConfig': {},
            'RollbackStagingConfig': {},
            'BatchSetCdnDomainConfig': batch_response,
            'RefreshObjectCaches': {'RefreshTaskId': 'task-789'},
        })
        routes = {
            'retire_unlisted_articles': True,
            'retire_daily_archives': True,
            'keep_articles': ['pid_keep', 'pid_moved'],
            'redirects': {'pid_moved': '/blog/2026/moved'},
        }

        def fake_fetch(url):
            if url.endswith('/article/pid_moved'):
                return 301, {'location': '/blog/2026/moved'}
            if '/article/retired-seo-check-410' in url or url.endswith('/daily') or '/daily/' in url:
                return 410, {'x-robots-tag': 'noindex'}
            return 200, {}

        with mock.patch.object(mod, 'call_cdn_api', side_effect=fake_call):
            report = mod.deploy(
                object(),
                routes,
                mode='publish',
                fetcher=fake_fetch,
                sleeper=lambda _: None,
                verify_attempts=2,
                verify_delay=0,
            )
        self.assertTrue(report['published'])
        self.assertTrue(report['updated_in_place'])
        self.assertTrue(report['live_verification']['passed'])
        self.assertEqual(batch_attempts['n'], 2)
        actions = [a for a, _ in calls]
        self.assertEqual(
            [a for a in actions if a in ('SetCdnDomainStagingConfig', 'RollbackStagingConfig', 'BatchSetCdnDomainConfig', 'PublishStagingConfigToProduction')],
            ['SetCdnDomainStagingConfig', 'RollbackStagingConfig', 'BatchSetCdnDomainConfig', 'BatchSetCdnDomainConfig'],
        )
        batch_body = dict(calls)['BatchSetCdnDomainConfig']
        self.assertEqual(batch_body['DomainNames'], mod.DEFAULT_HOST)
        fn = json.loads(batch_body['Functions'])[0]
        self.assertEqual(fn['configId'], 987654321)

    def test_publish_verifies_live_200_301_and_410(self):
        fake_call, calls = make_fake_api(responses={
            'DescribeCdnDomainConfigs': {'DomainConfigs': {'DomainConfig': []}},
            'DescribeCdnDomainStagingConfig': {'DomainConfigs': []},
            'SetCdnDomainStagingConfig': {},
            'PublishStagingConfigToProduction': {},
            'RefreshObjectCaches': {'RefreshTaskId': 'task-123'},
        })
        routes = {
            'retire_unlisted_articles': True,
            'retire_daily_archives': True,
            'keep_articles': ['pid_keep', 'pid_moved'],
            'redirects': {'pid_moved': '/blog/2026/moved'},
        }

        def fake_fetch(url):
            if url.endswith('/article/pid_moved'):
                return 301, {'location': '/blog/2026/moved'}
            if '/article/retired-seo-check-410' in url or url.endswith('/daily') or '/daily/' in url:
                return 410, {'x-robots-tag': 'noindex'}
            return 200, {}

        with mock.patch.object(mod, 'call_cdn_api', side_effect=fake_call):
            report = mod.deploy(
                object(),
                routes,
                mode='publish',
                fetcher=fake_fetch,
                sleeper=lambda _: None,
                verify_attempts=2,
                verify_delay=0,
            )
        self.assertTrue(report['published'])
        self.assertTrue(report['live_verification']['passed'])
        self.assertTrue(report['cache_refresh']['task_id_present'])
        self.assertIn('PublishStagingConfigToProduction', [a for a, _ in calls])

    def test_publish_rolls_back_staging_if_publish_fails(self):
        fake_call, calls = make_fake_api(
            responses={
                'DescribeCdnDomainConfigs': {'DomainConfigs': {'DomainConfig': []}},
                'DescribeCdnDomainStagingConfig': {'DomainConfigs': []},
                'SetCdnDomainStagingConfig': {},
                'RollbackStagingConfig': {},
            },
            fail_on={'PublishStagingConfigToProduction': RuntimeError('boom')},
        )
        with mock.patch.object(mod, 'call_cdn_api', side_effect=fake_call):
            with self.assertRaises(RuntimeError):
                mod.deploy(object(), mod.load_routes(), mode='publish', fetcher=lambda u: (200, {}))
        self.assertIn('RollbackStagingConfig', [a for a, _ in calls])

    def test_rollback_deletes_named_rule(self):
        fake_call, calls = make_fake_api(responses={
            'DescribeCdnDomainConfigs': {
                'DomainConfigs': {
                    'DomainConfig': [{
                        'FunctionName': 'edge_function',
                        'ConfigId': 112233,
                        'Status': 'success',
                        'FunctionArgs': {
                            'FunctionArg': [{'ArgName': 'name', 'ArgValue': mod.RULE_NAME}]
                        },
                    }]
                }
            },
            'DescribeCdnDomainStagingConfig': {'DomainConfigs': []},
            'DeleteSpecificConfig': {},
            'RefreshObjectCaches': {'RefreshTaskId': 'task-456'},
        })
        with mock.patch.object(mod, 'call_cdn_api', side_effect=fake_call):
            report = mod.deploy(object(), mod.load_routes(), mode='rollback')
        self.assertTrue(report['deleted'])
        self.assertIn(('DeleteSpecificConfig', {'DomainName': mod.DEFAULT_HOST, 'ConfigId': '112233'}), calls)


if __name__ == '__main__':
    unittest.main()
