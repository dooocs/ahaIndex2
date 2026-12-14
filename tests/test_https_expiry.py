from datetime import datetime, timedelta, timezone
import io
import os
from pathlib import Path
import ssl
import tempfile
import unittest
from unittest.mock import patch

from scripts import check_https_expiry as monitor


NOW = datetime(2026, 12, 15, tzinfo=timezone.utc)
HOST, WWW = monitor.HOSTS


class ExpiryTests(unittest.TestCase):
    def test_boundaries_and_catch_up(self):
        for left, threshold in [(15.01, None), (15, 15), (8, 15), (7, 7),
                                (3.1, 7), (3, 3), (0.01, 3), (0, 0), (-2, 0)]:
            with self.subTest(left=left):
                expiry = NOW + timedelta(days=left)
                report = monitor.inspect_expiry(HOST, expiry, 'abc', NOW)
                expected = '' if threshold is None else f'{HOST}-abc-{threshold}'
                self.assertEqual(report.key, expected)

    def test_renewal_and_domains_are_independent(self):
        expiry = NOW + timedelta(days=5)
        keys = [monitor.inspect_expiry(h, expiry, fp, NOW).key
                for h in monitor.HOSTS for fp in ('abc', 'def')]
        self.assertEqual(len(set(keys)), 4)
        self.assertEqual(keys[0], monitor.inspect_expiry(HOST, expiry, 'abc', NOW + timedelta(days=1)).key)

    @patch.object(monitor.time, 'sleep')
    @patch.object(monitor, 'fetch_leaf')
    def test_transient_timeout(self, fetch, sleep):
        fetch.side_effect = [TimeoutError(), (NOW + timedelta(days=60), 'abc')]
        self.assertFalse(monitor.check(WWW, NOW).key)
        self.assertEqual(fetch.call_count, 2)

    @patch.object(monitor.time, 'sleep')
    @patch.object(monitor, 'fetch_leaf')
    def test_invalid_tls_or_network_failure(self, fetch, sleep):
        error = ssl.SSLCertVerificationError()
        error.verify_code = 10
        for exception, text in [(error, '证书已过期'), (TimeoutError(), '无法完成')]:
            fetch.reset_mock()
            fetch.side_effect = exception
            report = monitor.check(WWW, NOW)
            self.assertEqual(fetch.call_count, 3)
            self.assertIn(text, report.message)
            self.assertTrue(report.key)

    @patch.object(monitor, 'check', return_value=monitor.Report('healthy'))
    def test_drill_does_not_suppress_real_alerts(self, check):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / 'result'
            with patch.dict(os.environ, {'GITHUB_OUTPUT': str(output)}, clear=True), \
                    patch('sys.argv', ['probe', HOST, '--drill']), patch('sys.stdout', io.StringIO()):
                monitor.main()
            self.assertIn('key=drill-amazingindex.com-demo-7', output.read_text())

    @patch.object(monitor, 'check', return_value=monitor.Report('expired', 'expired-key'))
    def test_cli_fails_on_expiry(self, check):
        with patch.dict(os.environ, {}, clear=True), patch('sys.argv', ['probe', HOST]), \
                patch('sys.stdout', io.StringIO()), self.assertRaises(SystemExit) as failed:
            monitor.main()
        self.assertEqual(failed.exception.code, 1)
