import hashlib
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from scripts.daily_release import deploy, plan, verified_plan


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

    def test_verify_published_scope(self):
        def sitemap(paths, index=False):
            tag, child = ("sitemapindex", "sitemap") if index else ("urlset", "url")
            rows = "".join(f"<{child}><loc>https://www.amazingindex.com/{p}</loc></{child}>" for p in paths)
            if not index and "daily/2026-01" in paths:
                rows += "<url><loc>https://www.amazingindex.com</loc></url>"
            return f'<{tag} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{rows}</{tag}>'.encode()

        files = {
            "sitemap.xml": sitemap(["sitemap-pages.xml", "sitemap-articles-2026.xml"], True),
            "sitemap-pages.xml": sitemap(["daily/2026-01", "daily/2026-01-02"]),
            "sitemap-articles-2026.xml": sitemap(["article/a", "article/b"]),
        }
        current = {k: hashlib.md5(v).hexdigest() for k, v in files.items()}
        for page in ["article/a", "article/b", "daily/2026-01-02", "article/old", "daily/2025-12-01"]:
            current[page] = current[page + "/index.html"] = "etag"
        bucket = Mock()
        bucket.get_object.side_effect = lambda key: Mock(read=lambda: files[key])
        built = {k: Mock(read_bytes=Mock(return_value=v)) for k, v in files.items()}
        built["sitemap-articles-2026.xml"].read_bytes.return_value = sitemap(["article/b"])
        built.update(dict.fromkeys(["article/b/index.html", "index.html", "data/summary.json", "daily/2026-01-02/index.html"]))
        batch = {"operation": "offline", "ids": ["a"], "empty": []}
        self.assertEqual(verified_plan(batch, bucket, current, built), {"article/a", "article/a/index.html"})
        with self.assertRaisesRegex(RuntimeError, "unexpected missing"):
            verified_plan(dict(batch, ids=["old"]), bucket, current, built)
        with self.assertRaisesRegex(RuntimeError, "disagree"):
            verified_plan(batch, bucket, current, {**built, "article/c/index.html": None})
        with self.assertRaisesRegex(RuntimeError, "listed page missing"):
            verified_plan(batch, bucket, {k: v for k, v in current.items() if k != "article/b/index.html"}, built)
        with self.assertRaisesRegex(RuntimeError, "changed since listing"):
            verified_plan(batch, bucket, {**current, "sitemap.xml": "stale"}, built)
        built["sitemap-articles-2026.xml"].read_bytes.return_value = sitemap(["article/b", "article/old"])
        with self.assertRaisesRegex(RuntimeError, "unlisted page collision"):
            verified_plan(batch, bucket, current, {**built, "article/old/index.html": None})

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
