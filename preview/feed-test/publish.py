"""Publish only the two preview pages, their clean URLs and referenced photos."""
import hashlib
import json
import os
import re
import sys
from pathlib import Path

import oss2

root = Path(sys.argv[1])
here = Path(__file__).parent
editions = json.loads((here / "editions.json").read_text())
expected_tea = {row[group]["image"]["file"] for row in editions for group in ("history", "fashion", "pet")}
expected_creators = {row["image"] for row in json.loads((here / "samples/creators.json").read_text())}
pages = [("feed-test/tea/index.html", root / "tea/index.html", "tea", expected_tea),
         ("feed-test/tea", root / "tea/index.html", "tea", expected_tea),
         ("feed-test/index.html", root / "index.html", "creators", expected_creators),
         ("feed-test", root / "index.html", "creators", expected_creators)]
for key, path, kind, expected in pages:
    page = path.read_bytes()
    if f'data-feed-test-preview="{kind}"'.encode() not in page or b'name="robots" content="noindex,nofollow,noarchive"' not in page:
        raise SystemExit("Unmarked preview: " + key)
    found = {name.decode() for name in re.findall(rb'<img src="/feed-test/media/([a-f0-9]{64}\.webp)"', page)}
    if found != expected:
        raise SystemExit("Referenced photos differ from the selected photos: " + key)
assets = sorted((root / "media").glob("*.webp"))
if {p.name for p in assets} != expected_tea | expected_creators:
    raise SystemExit("Unexpected preview media files")
for asset in assets:
    if hashlib.sha256(asset.read_bytes()).hexdigest() + ".webp" != asset.name:
        raise SystemExit("Preview photo digest mismatch")
auth = oss2.Auth(os.environ["OSS_ACCESS_KEY_ID"], os.environ["OSS_ACCESS_KEY_SECRET"])
bucket = oss2.Bucket(auth, "https://oss-cn-hangzhou.aliyuncs.com", "amazingindex")
for key, *_ in pages:
    if bucket.object_exists(key) and b"data-feed-test-preview=" not in bucket.get_object(key).read():
        raise SystemExit("Existing object belongs to another page: " + key)
for asset in assets:
    bucket.put_object("feed-test/media/" + asset.name, asset.read_bytes(),
                      headers={"Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable"})
for key, path, *_ in pages:
    bucket.put_object(key, path.read_bytes(), headers={"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, max-age=0"})
print(f"Published two preview pages and {len(assets)} photos")
