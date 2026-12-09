"""Read the public author timelines. Add --snapshot NEW_DIR to refetch the eight
selected posts and generate their dated photo previews. Requires lxml and Pillow.
Fetching samples never enrolls an author in a production job.
"""
import argparse
import hashlib
import io
import json
import re
import tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from lxml import html
from PIL import Image, ImageOps

ROOT = Path(__file__).parent
USER_AGENT = "AmazingIndex/1.0 (+https://www.amazingindex.com/about; public feed preview)"


def read(url, media=False):
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "image/*" if media else "text/html,application/xml;q=0.9,*/*;q=0.5"})
    limit = 12_000_000 if media else 6_000_000
    with urlopen(request, timeout=22) as reply:
        kind = reply.headers.get_content_type()
        if not (kind.startswith("image/") if media else kind == "text/html"):
            raise ValueError(f"Unexpected {kind} from {urlsplit(url).hostname}")
        data = reply.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Source exceeds the preview size limit")
    return data if media else html.fromstring(data, parser=html.HTMLParser(encoding="utf-8"))


def discover(person):
    page = read(person["profile"])
    if person["platform"] == "instagram":
        handle = person["account"]
        title = page.xpath('//meta[@property="og:title"]/@content')
        if not title or f"(@{handle})" not in title[0].lower():
            raise ValueError(f"Could not identify Instagram profile {handle}")
        matches = (re.fullmatch(rf"/{re.escape(handle)}/p/([\w-]+)/", href) for href in page.xpath('//a[.//img]/@href'))
        return list(dict.fromkeys(m[1] for m in matches if m))
    ids = []
    for link in page.xpath('//a[@class="post-link"]'):
        if link.xpath('.//*[@class="post-repost"]') or link.xpath('.//*[@class="uname"]/text()') != [person["account"]]:
            continue
        m = re.fullmatch(r"/news/detail/(\d+)\.html", link.get("href", ""))
        if m:
            ids.append(m[1])
    return list(dict.fromkeys(ids))


def instagram_post(person):
    post_id = person["post"]
    url = f"https://www.instagram.com/p/{post_id}/"
    page = read(url)
    meta = {el.get("property"): el.get("content", "") for el in page.xpath('//meta[@property]')}
    canonical = meta.get("og:url", "").rstrip("/")
    if canonical != f'https://www.instagram.com/{person["account"]}/p/{post_id}':
        raise ValueError(f"Instagram post owner or ID mismatch for {url}")
    match = re.search(r' - ' + re.escape(person["account"]) + r' on ([A-Za-z]+ \d{1,2}, \d{4}):', meta.get("og:description", ""), re.I)
    if not match:
        raise ValueError(f"Missing original publication date for {url}")
    published = datetime.strptime(match[1], "%B %d, %Y").date().isoformat()
    # Use the publisher's displayed day consistently: some public responses omit times.
    embed = read(url + "embed/")
    image = embed.xpath('//a[contains(concat(" ", @class, " "), " EmbeddedMedia ")]/img[@class="EmbeddedMediaImage"]/@src')
    permalink = embed.xpath('//a[contains(concat(" ", @class, " "), " EmbeddedMedia ")]/@href')
    if not image or not permalink or urlsplit(permalink[0]).path.strip("/") not in {f'p/{post_id}', f'{person["account"]}/p/{post_id}'}:
        raise ValueError(f"Missing native photo preview for {url}")
    if not (urlsplit(image[0]).hostname or "").endswith((".cdninstagram.com", ".fbcdn.net")):
        raise ValueError("Unexpected Instagram photo host")
    return canonical + "/", published, image[0]


def sina_post(person, listed):
    post_id = person["post"]
    url = f"https://www.sina.cn/news/detail/{post_id}.html"
    page = read(url)
    author = "".join(page.xpath('//*[@class="user-info"]//*[@class="username"]//text()')).strip()
    if author != person["account"]:
        raise ValueError(f"Sina post owner mismatch for {url}")
    # The original post can outlive its position in the public timeline.
    detail_profile = page.xpath('//*[@class="user-info"]//a/@href')
    if post_id not in listed and not any(urlsplit(h).path == urlsplit(person["profile"]).path for h in detail_profile):
        raise ValueError(f"Could not confirm the Sina account ID for {url}")
    stamp = page.xpath('//*[@class="user-info"]//*[@class="pub-time"]/text()')[0].strip()
    published = datetime.strptime(stamp, "%y-%m-%d %H:%M").replace(tzinfo=ZoneInfo("Asia/Shanghai")).isoformat(timespec="minutes")
    images = page.xpath('//article[@class="article-content"]//*[@class="image-grid"]/img/@src')
    index = person.get("photoIndex", 0)
    if index >= len(images) or not (urlsplit(images[index]).hostname or "").endswith(".sinaimg.cn"):
        raise ValueError(f"Missing original attached picture for {url}")
    return url, published, images[index]


def collect(person, snapshot):
    listed = discover(person)
    if not listed:
        raise ValueError("Timeline returned no original posts for " + person["name"])
    if snapshot is None:
        return {"name": person["name"], "profile": person["profile"], "nativePostIds": listed}
    url, published, image_url = instagram_post(person) if person["platform"] == "instagram" else sina_post(person, listed)
    with Image.open(io.BytesIO(read(image_url, media=True))) as original:
        if min(original.size) < 120:
            raise ValueError("Source returned a placeholder")
        picture = ImageOps.exif_transpose(original).convert("RGB")
        picture.thumbnail((500, 560), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        picture.save(out, format="WEBP", quality=81, method=6, exif=b"")
    data = out.getvalue()
    filename = hashlib.sha256(data).hexdigest() + ".webp"
    (snapshot / "media" / filename).write_bytes(data)
    return {**{k: person[k] for k in ("key", "name", "account", "platform", "profile", "tag", "caption", "alt")},
            "source": url, "published": published, "image": filename, "width": picture.width, "height": picture.height}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", type=Path, help="Write a new sample snapshot under this (absent) directory")
    target = parser.parse_args().snapshot
    people = json.loads((ROOT / "creator-picks.json").read_text())
    if target is not None:
        if target.exists():
            parser.error("--snapshot requires a new output directory")
        target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent if target else None) as scratch:
        output = Path(scratch) / "snapshot" if target else None
        if output:
            (output / "media").mkdir(parents=True)
        with ThreadPoolExecutor(max_workers=3) as workers:
            rows = list(workers.map(lambda person: collect(person, output), people))
        if output:
            (output / "creators.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            output.rename(target)
            for row in rows:
                print(row["name"], row["published"], row["source"], f'{row["width"]}×{row["height"]}')
        else:
            print(json.dumps(rows, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
