import hashlib
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from scripts.daily_release import deploy, plan


class ReleaseTests(unittest.TestCase):
    def test_exact_removed(self):
        keep = {"index.html", "data/summary.json", "article/b", "daily/2026-01-02"}
        delta = {"article/a", "article/a/index.html", "daily/2026-01-01"}
        batch = {"operation": "offline", "ids": ["a"], "empty": ["2026-01-01"]}
        self.assertEqual(plan(batch, keep | delta, keep), delta)
        with self.assertRaises(RuntimeError):
            plan(batch, keep | delta | {"article/c"}, keep)
        with self.assertRaises(RuntimeError):
            plan(batch, keep | delta, keep | {"article/a"})

    def test_rollback(self):
        state = {"index.html": b"before", "article/a": b"article"}
        bucket = Mock()
        bucket.get_object.side_effect = lambda k: Mock(headers={}, read=lambda: state[k])
        bucket.delete_object.side_effect = state.pop
        bucket.put_object.side_effect = lambda k, data, headers: state.update({k: data})
        current = {k: hashlib.md5(v).hexdigest() for k, v in state.items()}
        with tempfile.TemporaryDirectory() as work, patch("scripts.daily_release.refresh") as refresh:
            old = os.getcwd()
            try:
                os.chdir(work)
                path = Path("index.html")
                path.write_text("after")
                with self.assertRaisesRegex(ValueError, "cdn"):
                    deploy(
                        bucket,
                        current,
                        {"index.html": path},
                        {"article/a"},
                        Mock(),
                        Mock(side_effect=ValueError("cdn")),
                    )
                self.assertEqual(state, {"index.html": b"before", "article/a": b"article"})
                self.assertEqual(refresh.call_count, 2)
            finally:
                os.chdir(old)
