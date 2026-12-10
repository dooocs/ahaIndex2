"""Publish the creator preview and remove only objects owned by the former tea preview."""
import hashlib
import json
import os
import re
import sys
from pathlib import Path

import oss2

root = Path(sys.argv[1])
here = Path(__file__).parent
site = "https://www.amazingindex.com/"
page = (root / "index.html").read_bytes()
creator_marker = b'data-feed-test-preview="creators"'
tea_marker = b'data-feed-test-preview="tea"'
if (creator_marker not in page or b'name="robots" content="noindex,nofollow,noarchive"' not in page
        or b"/feed-test/tea" in page or b"daily-break-preview" in page):
    raise SystemExit("Expected a noindex creator preview with no tea links")

expected = {row["image"] for row in json.loads((here / "samples/creators.json").read_text())}
referenced = {name.decode() for name in re.findall(rb'<img src="/feed-test/media/([a-f0-9]{64}\.webp)"', page)}
assets = sorted((root / "media").glob("*.webp"))
if referenced != expected or {p.name for p in assets} != expected:
    raise SystemExit("Preview media differs from the creator selections")
for asset in assets:
    if hashlib.sha256(asset.read_bytes()).hexdigest() + ".webp" != asset.name:
        raise SystemExit("Preview photo digest mismatch")

retired = set((here / "retired-tea-media.txt").read_text().splitlines()) - expected
if not all(re.fullmatch(r"[a-f0-9]{64}\.webp", name) for name in retired):
    raise SystemExit("Invalid retired preview media filename")
creator_keys = ("feed-test/index.html", "feed-test")
tea_keys = ("feed-test/tea/index.html", "feed-test/tea")
auth = oss2.Auth(os.environ["OSS_ACCESS_KEY_ID"], os.environ["OSS_ACCESS_KEY_SECRET"])
bucket = oss2.Bucket(auth, "https://oss-cn-hangzhou.aliyuncs.com", "amazingindex")
for keys, marker in ((creator_keys, creator_marker), (tea_keys, tea_marker)):
    for key in keys:
        if bucket.object_exists(key) and marker not in bucket.get_object(key).read():
            raise SystemExit("Existing object belongs to another page: " + key)

for asset in assets:
    key = "feed-test/media/" + asset.name
    if not bucket.object_exists(key):
        bucket.put_object(key, asset.read_bytes(),
                          headers={"Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable"})
for key in creator_keys:
    bucket.put_object(key, page, headers={"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, max-age=0"})

media_keys = ["feed-test/media/" + name for name in sorted(retired)]
for key in (*tea_keys, *media_keys):
    if bucket.object_exists(key):
        bucket.delete_object(key)

urls = [site + key for key in (*creator_keys, "feed-test/", *tea_keys, "feed-test/tea/", *media_keys)]
# Older bookmarks used query strings on either preview. Fragments never reach the CDN.
editions = json.loads((here / "editions.json").read_text())
queries = ["view=framed"] + ["day=" + row["date"] for row in editions]
for prefix in ("feed-test/", "feed-test/tea/"):
    urls.extend(site + prefix + "?" + query for query in queries)
urls.append(site + "feed-test/?sample=fitness")
(root / "refresh-urls.txt").write_text("\n".join(urls) + "\n")
print(f"Published the creator preview. Retired two tea HTML keys and checked {len(retired)} tea-only media keys.")
