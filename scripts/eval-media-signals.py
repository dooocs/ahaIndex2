#!/usr/bin/env python3
"""Project-agnostic deterministic primary-visual & cover-image quality gate.

Catches defects that naive file-existence / byte-size checks miss:
  1. Exact dimensions or minimum width + aspect ratio (default 1280x720, 16:9).
  2. File size budget (default 6 KB .. 250 KB).
  3. Blank / solid-color / monotone placeholders (Shannon entropy + 64-bin RGB dominance).
  4. Washed-out / low-contrast compositions (3%..97% luminance dynamic range at thumbnail scale).
  5. Blurry / muddy / detail-starved images (central focal edge energy at 184x103 thumbnail scale).
  6. Clipped pure-white / pure-black washout screenshots.

Optionally renders a side-by-side Hero (480x270) + 1:1 Card Thumbnail (184x103)
visual QA contact sheet PNG via `--contact-sheet <path>`.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter


def iter_pixels(im: Image.Image):
    if hasattr(im, "get_flattened_data"):
        return im.get_flattened_data()
    return im.getdata()


def analyze_image(
    path: Path,
    *,
    width: int | None = 1280,
    height: int | None = 720,
    min_width: int = 1200,
    aspect: float | None = 16 / 9,
    min_bytes: int = 6_000,
    max_bytes: int = 250_000,
    allowed_formats: set[str] | None = None,
) -> dict[str, Any]:
    problems: list[str] = []
    size_bytes = path.stat().st_size
    if size_bytes < min_bytes:
        problems.append(f"file too small ({size_bytes}B < {min_bytes}B)")
    if size_bytes > max_bytes:
        problems.append(f"file exceeds budget ({size_bytes}B > {max_bytes}B)")

    try:
        with Image.open(path) as probe:
            probe.verify()
        im = Image.open(path)
        im.load()
    except Exception as exc:  # noqa: BLE001
        return {
            "file": str(path),
            "name": path.name,
            "ok": False,
            "problems": [f"corrupt or unreadable image: {exc}"],
        }

    fmt = (im.format or "").upper()
    if allowed_formats and fmt not in allowed_formats:
        problems.append(f"format {fmt or 'UNKNOWN'} not in {sorted(allowed_formats)}")

    w, h = im.size
    if width is not None and height is not None:
        if (w, h) != (width, height):
            problems.append(f"dimensions {w}x{h} != {width}x{height}")
    else:
        if w < min_width:
            problems.append(f"width {w}px < {min_width}px")
        if aspect is not None and h > 0:
            drift = abs((w / h) - aspect) / aspect
            if drift > 0.03:
                problems.append(f"aspect ratio {w/h:.3f} drifts from {aspect:.3f}")

    rgb = im.convert("RGB")
    gray = im.convert("L")

    # 1. Global luminance Shannon entropy
    hist = gray.histogram()
    total = sum(hist) or 1
    entropy = -sum((c / total) * math.log2(c / total) for c in hist if c > 0)
    if entropy < 2.2:
        problems.append(f"low visual entropy ({entropy:.2f} < 2.20; blank or near-solid image)")

    # 2. 64-bin RGB color dominance & pure black/white clipping
    sample = rgb.resize((160, 90), Image.Resampling.BILINEAR)
    sample_total = 160 * 90
    bins: dict[tuple[int, int, int], int] = {}
    clipped = 0
    for r, g, b in iter_pixels(sample):
        if (r >= 253 and g >= 253 and b >= 253) or (r <= 2 and g <= 2 and b <= 2):
            clipped += 1
        key = (r >> 6, g >> 6, b >> 6)
        bins[key] = bins.get(key, 0) + 1

    dom_share = max(bins.values()) / sample_total
    significant_bins = sum(1 for count in bins.values() if count / sample_total >= 0.003)
    clipped_share = clipped / sample_total

    if dom_share > 0.94 or significant_bins < 4:
        problems.append(
            f"monotone palette (dominant_bin={dom_share:.2f}, distinct_bins={significant_bins})"
        )
    if clipped_share > 0.78:
        problems.append(f"excessive pure-white/black clipping ({clipped_share:.2f} > 0.78)")

    # 3. Multi-scale clarity at 184x103 card thumbnail resolution
    thumb_gray = gray.resize((184, 103), Image.Resampling.LANCZOS)
    sorted_lums = sorted(iter_pixels(thumb_gray))
    n = len(sorted_lums)
    dyn_range = int(sorted_lums[int(n * 0.97)] - sorted_lums[int(n * 0.03)])
    if dyn_range < 90:
        problems.append(f"low thumbnail contrast dynamic range ({dyn_range} < 90)")

    edges = thumb_gray.filter(ImageFilter.FIND_EDGES)
    tw, th = thumb_gray.size
    focal = edges.crop((int(tw * 0.15), int(th * 0.15), int(tw * 0.85), int(th * 0.85)))
    focal_pixels = list(iter_pixels(focal))
    thumb_edge = sum(focal_pixels) / max(1, len(focal_pixels))
    if thumb_edge < 14.0:
        problems.append(f"blurry or detail-starved focal subject at 184px thumbnail (edge={thumb_edge:.1f} < 14.0)")

    im.close()
    return {
        "file": str(path),
        "name": path.name,
        "ok": len(problems) == 0,
        "format": fmt,
        "width": w,
        "height": h,
        "bytes": size_bytes,
        "metrics": {
            "entropy": round(entropy, 2),
            "dominant_bin_share": round(dom_share, 3),
            "distinct_bins": significant_bins,
            "clipped_share": round(clipped_share, 3),
            "thumbnail_dynamic_range": dyn_range,
            "thumbnail_focal_edge": round(thumb_edge, 1),
        },
        "problems": problems,
    }


def render_contact_sheet(results: list[dict[str, Any]], out_path: Path) -> None:
    valid = [r for r in results if Path(r["file"]).is_file() and "width" in r]
    if not valid:
        return
    pad = 20
    row_h = 294
    sheet_w = 760
    sheet_h = pad + len(valid) * row_h
    sheet = Image.new("RGB", (sheet_w, sheet_h), (245, 240, 230))
    draw = ImageDraw.Draw(sheet)

    for idx, item in enumerate(valid):
        y0 = pad + idx * row_h
        try:
            src = Image.open(item["file"]).convert("RGB")
        except Exception:  # noqa: BLE001
            continue
        hero = src.resize((480, 270), Image.Resampling.LANCZOS)
        thumb = src.resize((184, 103), Image.Resampling.LANCZOS)
        src.close()

        sheet.paste(hero, (pad, y0))
        border_color = (33, 92, 76) if item["ok"] else (159, 57, 46)
        draw.rectangle([pad - 1, y0 - 1, pad + 480, y0 + 270], outline=border_color, width=2)

        tx = pad + 504
        ty = y0 + 22
        draw.text((tx, y0 + 2), "1:1 Thumbnail (184x103)", fill=(85, 76, 66))
        sheet.paste(thumb, (tx, ty))
        draw.rectangle([tx - 1, ty - 1, tx + 184, ty + 103], outline=(183, 166, 146), width=1)

        m = item["metrics"]
        status = "PASS" if item["ok"] else "FAIL"
        lines = [
            f"[{status}] {item['name'][:30]}",
            f"{item['width']}x{item['height']}  {item['bytes'] // 1024}KB  {item['format']}",
            f"entropy={m['entropy']}  dom={m['dominant_bin_share']}",
            f"dyn={m['thumbnail_dynamic_range']}  edge={m['thumbnail_focal_edge']}",
        ]
        if item["problems"]:
            lines.append(item["problems"][0][:34])
        for li, text in enumerate(lines):
            color = border_color if li == 0 else (36, 29, 22)
            draw.text((tx, ty + 114 + li * 20), text, fill=color)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "PNG", optimize=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit primary visual / cover assets for signal quality.")
    parser.add_argument("--dir", type=Path, help="Directory of cover/hero images to audit.")
    parser.add_argument("files", nargs="*", type=Path, help="Explicit image files to audit.")
    parser.add_argument("--width", type=int, default=1280, help="Exact expected width (0 to use --min-width).")
    parser.add_argument("--height", type=int, default=720, help="Exact expected height (0 to use --aspect).")
    parser.add_argument("--min-width", type=int, default=1200)
    parser.add_argument("--aspect", type=float, default=16 / 9)
    parser.add_argument("--min-bytes", type=int, default=6_000)
    parser.add_argument("--max-bytes", type=int, default=250_000)
    parser.add_argument("--formats", type=str, default="WEBP", help="Comma-separated allowed formats (empty for any).")
    parser.add_argument("--contact-sheet", type=Path, help="Optional output PNG contact sheet path.")
    parser.add_argument("--json", action="store_true", help="Print JSON summary.")
    args = parser.parse_args()

    targets: list[Path] = []
    if args.dir:
        if not args.dir.is_dir():
            print(f"Directory not found: {args.dir}", file=sys.stderr)
            return 2
        targets.extend(
            sorted(
                p
                for p in args.dir.iterdir()
                if p.is_file() and p.suffix.lower() in {".webp", ".png", ".jpg", ".jpeg", ".avif"}
            )
        )
    targets.extend(args.files)
    if not targets:
        print("No image files found to audit.", file=sys.stderr)
        return 2

    allowed = {f.strip().upper() for f in args.formats.split(",") if f.strip()} or None
    exact_w = args.width if args.width > 0 else None
    exact_h = args.height if args.height > 0 else None

    results = [
        analyze_image(
            path,
            width=exact_w,
            height=exact_h,
            min_width=args.min_width,
            aspect=args.aspect,
            min_bytes=args.min_bytes,
            max_bytes=args.max_bytes,
            allowed_formats=allowed,
        )
        for path in targets
    ]

    if args.contact_sheet:
        render_contact_sheet(results, args.contact_sheet)

    failed = [r for r in results if not r["ok"]]
    if args.json:
        print(json.dumps({"total": len(results), "failed": len(failed), "results": results}, indent=2))
    else:
        for r in results:
            m = r.get("metrics", {})
            tag = "PASS" if r["ok"] else "FAIL"
            detail = (
                f"{r.get('width', '?')}x{r.get('height', '?')} {r.get('bytes', 0)//1024}KB "
                f"H={m.get('entropy', '?')} dyn={m.get('thumbnail_dynamic_range', '?')} edge={m.get('thumbnail_focal_edge', '?')}"
            )
            extra = f" -> {'; '.join(r['problems'])}" if r["problems"] else ""
            print(f"[{tag}] {r['name']}: {detail}{extra}")
        if args.contact_sheet:
            print(f"Contact sheet saved to {args.contact_sheet}")

    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
