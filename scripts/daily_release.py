"""Publish only a reviewed daily delta, with backup before any object changes."""

import concurrent.futures
import hashlib
import json
import mimetypes
import os
import re
import subprocess
import time
from pathlib import Path

SITE = "https://www.amazingindex.com"
SLUG = r"[A-Za-z0-9_-]{1,128}"
DATE = r"\d{4}-\d{2}-\d{2}"
PAGE = rf"(article/{SLUG}|daily/{DATE})(?:/index\.html)?"
# Only these additional indexes can change along with articles and dates.
INDEX = (
    r"index\.html|daily(?:/index\.html|/\d{4}-\d\d(?:/index\.html)?)?|"
    r"data/(?:summary|history|archive/(?:index|\d{4}-\d\d))\.json|"
    r"(?:rss|sitemap(?:-pages|-articles-\d{4})?)\.xml|robots\.txt"
)


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def parallel(fn, keys):
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(fn, sorted(keys)))


def rpc(batch, op):
    import requests

    key = os.environ["SUPABASE_BUILD_KEY"]
    res = requests.post(
        os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/rpc/daily_release",
        headers={"apikey": key, "Authorization": "Bearer " + key},
        json={"batch": batch, "op": op},
        timeout=45,
    )
    res.raise_for_status()
    return res.json()


def plan(manifest, current, built):
    require(manifest["operation"] in ("restore", "offline"), "unknown operation")
    ids, empty = manifest["ids"], manifest["empty"]
    require(not empty or manifest["operation"] == "offline", "invalid restore dates")
    require(ids and all(re.fullmatch(SLUG, p) for p in ids), "invalid article set")
    require(all(re.fullmatch(DATE, d) for d in empty), "invalid dates")
    roots = {"article/" + pid for pid in ids} | {"daily/" + d for d in empty}

    def pages(keys):
        return {match[1] for k in keys if (match := re.fullmatch(PAGE, k))}

    old, new = pages(current), pages(built)
    require(
        any(p.startswith("article/") for p in new) and any(p.startswith("daily/") for p in new),
        "empty site refused",
    )
    if manifest["operation"] == "offline":
        require(old - new == roots and not new - old, "unexpected missing or extra pages")
    else:
        require(
            not old - new and roots == {k for k in new - old if k.startswith("article/")},
            "restore set mismatch",
        )
        roots = set()
    remove = {key for root in roots for key in (root, root + "/index.html") if key in current}
    # Index files are retired only when the last approved day of that period leaves.
    for day in empty:
        month, year = day[:7], day[:4]
        for key in (
            "daily/" + month,
            "daily/" + month + "/index.html",
            "data/archive/" + month + ".json",
            "sitemap-articles-" + year + ".xml",
        ):
            if key in current and key not in built:
                period = year if key.startswith("sitemap") else month
                require(not any(k.startswith("daily/" + period) for k in new), "nonempty period")
                remove.add(key)
    require("index.html" in built and "data/summary.json" in built, "missing homepage or ledger")
    return remove


def files():
    result = {}
    for base in [Path("dist"), Path("export")]:
        for path in base.rglob("*"):
            if not path.is_file():
                continue
            key = path.relative_to(base).as_posix()
            if not (re.fullmatch(PAGE, key) or re.fullmatch(INDEX, key) or key.startswith("_astro/")):
                continue
            result[key] = path
            if key.endswith("/index.html") and not key.startswith("_astro/"):
                result[key[:-11]] = path
    return result


def refresh():
    subprocess.run(["python3", "scripts/refresh-cdn.py", "--directory"], check=True)


def verify_public(manifest):
    import requests

    expected = (404, 410) if manifest["operation"] == "offline" else (200,)
    paths = ["article/" + i for i in manifest["ids"]] + ["daily/" + d for d in manifest["empty"]]

    def check(path):
        for suffix in ("", "/", "/index.html", "?source=archive"):
            url = SITE + "/" + path + suffix
            for delay in (0, 4, 12, 24):
                time.sleep(delay)
                with requests.get(url, timeout=20, stream=True, allow_redirects=False) as res:
                    if res.status_code in expected:
                        break
            else:
                raise RuntimeError("unexpected public status for " + url)

    parallel(check, paths)
    for path in ("/", "/daily", "/sitemap.xml"):
        require(
            requests.get(SITE + path, timeout=20, allow_redirects=False).status_code == 200,
            "index failed",
        )


def deploy(bucket, current, built, remove, validate, finish):
    # Object paths never become local filesystem paths, so a bare key and its
    # index.html can be saved independently. Keep rollback copies off the website.
    backup = Path(".deploy/rollback")
    backup.mkdir(parents=True, exist_ok=False)
    changed = {k for k, f in built.items() if current.get(k) != hashlib.md5(f.read_bytes()).hexdigest()}
    saved = {}

    def save(k):
        name = hashlib.sha256(k.encode()).hexdigest()
        obj = bucket.get_object(k)
        raw = obj.read()
        require(hashlib.md5(raw).hexdigest() == current[k], "changed since inventory: " + k)
        (backup / name).write_bytes(raw)
        saved[k] = [
            name,
            {
                h: obj.headers[h]
                for h in ("Content-Type", "Cache-Control", "Content-Encoding")
                if h in obj.headers
            },
        ]

    parallel(save, (changed | remove) & current.keys())
    (backup / "manifest.json").write_text(
        json.dumps({"saved": saved, "new": sorted(changed - current.keys())})
    )
    validate()
    touched = set()

    def upload(k):
        path = built[k]
        mime = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if path.suffix == ".html":
            mime = "text/html; charset=utf-8"
        touched.add(k)
        bucket.put_object(
            k, path.read_bytes(), headers={"Content-Type": mime, "Cache-Control": "no-cache"}
        )

    def undo(k):
        if k in saved:
            name, headers = saved[k]
            bucket.put_object(k, (backup / name).read_bytes(), headers=headers)
        elif not k.startswith("_astro/"):
            bucket.delete_object(k)

    try:
        assets = {k for k in changed if k.startswith("_astro/")}
        parallel(upload, assets)
        parallel(upload, changed - assets)
        validate()

        def retire(key):
            touched.add(key)
            bucket.delete_object(key)

        parallel(retire, remove)
        refresh()
        finish()
    except UncertainCommit:
        raise
    except BaseException:
        try:
            parallel(undo, touched)
            refresh()
        except BaseException as exc:
            raise UncertainCommit("rollback needs operator review") from exc
        raise


class UncertainCommit(RuntimeError):
    """Keep publishing locked until a human resolves the ambiguous state."""


def main():
    import oss2

    batch = os.environ["DAILY_BATCH"]
    require(
        re.fullmatch("[0-9a-f-]{36}", batch)
        and os.environ["MODE"] == "full"
        and os.environ.get("CLEANUP", "none") == "none"
        and not os.getenv("DEPLOY_PREFIX")
        and os.environ.get("GITHUB_REF") == "refs/heads/main"
        and os.environ.get("AHA_DB_TARGET") == "consolidated",
        "invalid release configuration",
    )
    bucket = oss2.Bucket(
        oss2.Auth(os.environ["OSS_ACCESS_KEY_ID"], os.environ["OSS_ACCESS_KEY_SECRET"]),
        "https://oss-cn-hangzhou.aliyuncs.com",
        "amazingindex",
    )
    manifest = rpc(batch, "begin")
    try:
        subprocess.run(["bash", "scripts/run-deploy.sh"], check=True)
        current = json.loads(Path(".deploy/remote.json").read_text())["objects"]
        built = files()
        remove = plan(manifest, current, built)

        def validate():
            require(rpc(batch, "check") == manifest, "batch changed")

        def finish():
            verify_public(manifest)
            try:
                rpc(batch, "commit")
            except Exception:
                try:
                    state = rpc(batch, "status")["state"]
                except Exception as query_error:
                    raise UncertainCommit("check commit status before unlocking") from query_error
                if state != "applied":
                    raise

        deploy(bucket, current, built, remove, validate, finish)
    except UncertainCommit:
        raise
    except BaseException:
        rpc(batch, "fail")
        raise


if __name__ == "__main__":
    main()
