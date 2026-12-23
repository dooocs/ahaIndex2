import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))

import probe_cdn_edgescript as mod


class FakeCdnError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


class ProbeCdnEdgeScriptTest(unittest.TestCase):
    def test_synthetic_edgescript_size_and_guard(self):
        script = mod.build_synthetic_edgescript(120)
        self.assertIn(mod.PROBE_PREFIX, script)
        self.assertIn("rewrite(dst, 'enhance_redirect', 301)", script)
        self.assertIn('exit(410)', script)
        self.assertEqual(script.count('/blog/2026/probe-sample-'), 120)
        self.assertLess(len(script.encode('utf-8')), 12000)

    def test_summarize_configs_redacts_rule_body(self):
        body = {
            'DomainConfigs': {
                'DomainConfig': [
                    {
                        'FunctionName': 'edge_function',
                        'ConfigId': '123456',
                        'Status': 'success',
                        'FunctionArgs': {
                            'FunctionArg': [
                                {'ArgName': 'rule', 'ArgValue': 'secret_internal_rule_body'},
                                {'ArgName': 'pos', 'ArgValue': 'head'},
                                {'ArgName': 'enable', 'ArgValue': 'on'},
                                {'ArgName': 'pri', 'ArgValue': '0'},
                            ]
                        },
                    },
                    {
                        'FunctionName': 'https_force',
                        'Status': 'success',
                        'FunctionArgs': {'FunctionArg': [{'ArgName': 'enable', 'ArgValue': 'on'}]},
                    },
                ]
            }
        }
        summary = mod.summarize_domain_configs(body)
        serialized = json.dumps(summary)
        self.assertNotIn('secret_internal_rule_body', serialized)
        self.assertEqual(summary['edge_function_count'], 1)
        self.assertEqual(summary['edge_functions'][0]['rule_bytes'], len('secret_internal_rule_body'))

    def test_staging_skips_when_existing_staging_config_present(self):
        calls = []

        def fake_call(cdn, action, body):
            calls.append((action, body['DomainName']))
            if action == 'DescribeCdnDomainDetail':
                return {'GetDomainDetailModel': {'CdnType': 'web', 'DomainStatus': 'online', 'Scope': 'overseas'}}
            if action == 'DescribeCdnDomainConfigs':
                return {'DomainConfigs': {'DomainConfig': []}}
            if action == 'DescribeCdnDomainStagingConfig':
                return {'DomainConfigs': [{'FunctionName': 'edge_function'}]}
            raise AssertionError(f'Unexpected call: {action}')

        orig = mod.call_cdn_api
        mod.call_cdn_api = fake_call
        try:
            report = mod.probe(object(), test_staging=True, entry_count=10)
        finally:
            mod.call_cdn_api = orig

        self.assertTrue(report['staging_test']['skipped'])
        self.assertNotIn('SetCdnDomainStagingConfig', [a for a, _ in calls])

    def test_staging_success_always_rolls_back(self):
        calls = []

        def fake_call(cdn, action, body):
            calls.append((action, body['DomainName']))
            if action == 'DescribeCdnDomainDetail':
                return {'GetDomainDetailModel': {'CdnType': 'web', 'DomainStatus': 'online', 'Scope': 'global'}}
            if action == 'DescribeCdnDomainConfigs':
                return {'DomainConfigs': {'DomainConfig': []}}
            if action == 'DescribeCdnDomainStagingConfig':
                return {'DomainConfigs': []}
            if action in ('SetCdnDomainStagingConfig', 'RollbackStagingConfig'):
                return {'RequestId': 'ok'}
            raise AssertionError(f'Unexpected call: {action}')

        orig = mod.call_cdn_api
        mod.call_cdn_api = fake_call
        try:
            report = mod.probe(object(), test_staging=True, entry_count=120)
        finally:
            mod.call_cdn_api = orig

        cases = report['staging_test']['cases']
        self.assertEqual(len(cases), 1)
        self.assertTrue(cases[0]['staged'])
        self.assertTrue(cases[0]['rolled_back'])
        actions = [a for a, _ in calls]
        self.assertIn('SetCdnDomainStagingConfig', actions)
        self.assertIn('RollbackStagingConfig', actions)
        self.assertNotIn('PublishStagingConfigToProduction', actions)

    def test_staging_failure_falls_back_to_minimal_cases(self):
        attempts = []

        def fake_call(cdn, action, body):
            if action == 'DescribeCdnDomainDetail':
                return {'GetDomainDetailModel': {'CdnType': 'web'}}
            if action == 'DescribeCdnDomainConfigs':
                return {'DomainConfigs': {'DomainConfig': []}}
            if action == 'DescribeCdnDomainStagingConfig':
                return {'DomainConfigs': []}
            if action == 'SetCdnDomainStagingConfig':
                funcs = json.loads(body['Functions'])
                rule = dict((a['argName'], a['argValue']) for a in funcs[0]['functionArgs'])['rule']
                attempts.append(len(rule))
                if len(rule) > 500:
                    raise FakeCdnError('InvalidRule.Length', 'script too large')
                return {'RequestId': 'ok'}
            if action == 'RollbackStagingConfig':
                return {'RequestId': 'rb'}
            raise AssertionError(f'Unexpected call: {action}')

        orig = mod.call_cdn_api
        mod.call_cdn_api = fake_call
        try:
            report = mod.probe(object(), test_staging=True, entry_count=120)
        finally:
            mod.call_cdn_api = orig

        cases = report['staging_test']['cases']
        self.assertEqual(len(cases), 2)
        self.assertFalse(cases[0]['staged'])
        self.assertEqual(cases[0]['error_code'], 'InvalidRule.Length')
        self.assertTrue(cases[1]['staged'])
        self.assertTrue(cases[1]['rolled_back'])


if __name__ == '__main__':
    unittest.main()
