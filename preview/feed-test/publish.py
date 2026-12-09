"""Publish this static preview to the two feed-test keys and their own media prefix."""
import hashlib
import os
import re
import sys
from pathlib import Path

import oss2

root = Path(sys.argv[1])
page = (root / "index.html").read_bytes()
if b'data-feed-test-preview=' not in page or b'name="robots" content="noindex,nofollow,noarchive"' not in page:
    raise SystemExit("Expected a marked, noindex preview")
auth = oss2.Auth(os.environ["OSS_ACCESS_KEY_ID"], os.environ["OSS_ACCESS_KEY_SECRET"])
bucket = oss2.Bucket(auth, "https://oss-cn-hangzhou.aliyuncs.com", "amazingindex")
pages = ("feed-test/index.html", "feed-test")
for key in pages:
    if bucket.object_exists(key) and b'data-feed-test-preview=' not in bucket.get_object(key).read():
        raise SystemExit("Existing object belongs to another page: " + key)
assets = sorted((root / "media").glob("*.webp"))
referenced = {name.decode() for name in re.findall(rb'<img src="/feed-test/media/([0-9a-f]{64}\.webp)"', page)}
if len(referenced) != 21 or {asset.name for asset in assets} != referenced:
    raise SystemExit("Expected the three referenced images for each of the seven editions")
for asset in assets:
    data = asset.read_bytes()
    if not re.fullmatch(r"[0-9a-f]{64}\.webp",asset.name) or hashlib.sha256(data).hexdigest() != asset.stem:
        raise SystemExit("Preview image digest mismatch")
    bucket.put_object("feed-test/media/" + asset.name,data,headers={"Content-Type":"image/webp","Cache-Control":"public, max-age=31536000, immutable"})
for key in pages:
    bucket.put_object(key,page,headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store, max-age=0"})
print(f"Published two HTML objects and {len(assets)} images for /feed-test/")
