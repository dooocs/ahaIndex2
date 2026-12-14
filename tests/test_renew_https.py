import unittest
from contextlib import ExitStack
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch

from scripts import renew_https as https


APEX, WWW = https.HOSTS
NOW = datetime.now(timezone.utc)


def binding(days, serial=b'current', lifetime=90):
    cert = Mock(not_valid_after_utc=NOW + timedelta(days=days),
                not_valid_before_utc=NOW + timedelta(days=days - lifetime))
    cert.fingerprint.return_value = serial
    return https.Binding(cert, '123', 'cn-hangzhou', 'amazingindex-le-example')


class RenewalTests(unittest.TestCase):
    def setUp(self):
        self.cdn = Mock()
        self.enterContext(patch('builtins.print'))
        for func in ('binding', 'verify_live', 'issue', 'upload', 'bind_existing', 'wait_for_deploy'):
            mock = self.enterContext(patch.object(https, func))
            setattr(self, func, mock)

    def test_window_tracks_certificate_lifetime(self):
        for days in (90, 64, 45):
            cert = binding(days, lifetime=days).cert
            threshold = NOW + timedelta(days=days) * 2 / 3
            self.assertFalse(https.due(cert, threshold - timedelta(seconds=1)))
            self.assertTrue(https.due(cert, threshold))

    def test_healthy_is_read_only(self):
        self.binding.return_value = binding(80)
        https.renew(self.cdn, 'auto')
        self.assertEqual([c.args[0] for c in self.verify_live.call_args_list], list(https.HOSTS))
        self.issue.assert_not_called()
        self.upload.assert_not_called()
        self.bind_existing.assert_not_called()

    def test_staging_cannot_change_bindings(self):
        self.binding.return_value = binding(1)
        https.renew(self.cdn, 'staging')
        self.issue.assert_called_once_with(staging=True)
        self.upload.assert_not_called()
        self.bind_existing.assert_not_called()

    def test_due_issues_once_and_verifies_apex_before_www(self):
        self.binding.return_value = binding(25)
        new = binding(64, b'new', 64)
        self.issue.return_value = [new.cert], 'key'
        self.wait_for_deploy.return_value = new
        self.bind_existing.side_effect = lambda *_: self.wait_for_deploy.assert_called_once_with(
            self.cdn, APEX, new.cert)
        https.renew(self.cdn, 'auto')
        self.issue.assert_called_once_with(staging=False)
        self.upload.assert_called_once_with(self.cdn, APEX, [new.cert], 'key')
        self.bind_existing.assert_called_once_with(self.cdn, WWW, new)
        self.assertEqual(self.wait_for_deploy.call_args_list[-1].args, (self.cdn, WWW, new.cert))

    def test_bad_apex_does_not_propagate(self):
        self.binding.return_value = binding(1)
        self.issue.return_value = [binding(90).cert], 'key'
        self.wait_for_deploy.side_effect = RuntimeError()
        with self.assertRaises(RuntimeError):
            https.renew(self.cdn, 'auto')
        self.bind_existing.assert_not_called()

    def test_partial_deploy_recovers_without_new_order(self):
        new = binding(80, b'new')
        self.binding.side_effect = [new, binding(15)]
        https.renew(self.cdn, 'auto')
        self.issue.assert_not_called()
        self.upload.assert_not_called()
        self.verify_live.assert_called_once_with(APEX, new.cert)
        self.bind_existing.assert_called_once_with(self.cdn, WWW, new)

    def test_bad_newer_live_certificate_blocks_recovery(self):
        self.binding.side_effect = [binding(80, b'new'), binding(15)]
        self.verify_live.side_effect = RuntimeError()
        with self.assertRaises(RuntimeError):
            https.renew(self.cdn, 'auto')
        self.bind_existing.assert_not_called()
        self.issue.assert_not_called()

    def test_never_replace_with_shorter_validity(self):
        self.binding.return_value = binding(80)
        self.issue.return_value = [binding(64).cert], 'key'
        with self.assertRaises(ValueError):
            https.renew(self.cdn, 'rotate')
        self.upload.assert_not_called()


class CloudTests(unittest.TestCase):
    def test_challenge_cleanup_even_if_validation_fails(self):
        bucket = Mock()
        path = '/.well-known/acme-challenge/test-token'
        with patch.object(https, 'urlopen') as fetch:
            fetch.return_value.__enter__.return_value = SimpleNamespace(status=404)
            with self.assertRaises(RuntimeError), ExitStack() as stack:
                https.publish(bucket, stack, WWW, path, b'challenge')
        put = bucket.put_object.call_args.args[0]
        self.assertTrue(put.forbid_overwrite)
        self.assertEqual(put.key, path[1:])
        self.assertEqual(bucket.delete_object.call_args.args[0].key, put.key)

    def test_do_not_clean_up_preexisting_object(self):
        bucket = Mock()
        bucket.put_object.side_effect = RuntimeError()
        with self.assertRaises(RuntimeError), ExitStack() as stack:
            https.publish(bucket, stack, APEX, '/.well-known/acme-challenge/test', b'x')
        bucket.delete_object.assert_not_called()

    def test_cannot_write_outside_challenge_path(self):
        bucket = Mock()
        with self.assertRaises(ValueError), ExitStack() as stack:
            https.publish(bucket, stack, WWW, '/.well-known/acme-challenge/../index.html', b'x')
        bucket.put_object.assert_not_called()

    def test_private_key_only_in_https_post_body(self):
        cdn = Mock()
        https.set_certificate(cdn, APEX, CertType='upload', SSLPri='test')
        params, request, _ = cdn.call_api.call_args.args
        self.assertEqual((params.protocol, params.method), ('HTTPS', 'POST'))
        self.assertFalse(request.query)
        self.assertEqual(request.body['SSLPri'], 'test')
        self.assertEqual(request.body['SSLProtocol'], 'on')
