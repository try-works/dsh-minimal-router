#!/usr/bin/env python3
"""Compose labelled Paper-vs-live side-by-side artifacts (docs/STYLE-CHECK.md §5).

Usage: compose-compare.py <paper> <live> <out> "<paper label>" "<live label>" [crop_left]
The Paper boards draw the main area (tab bar down), not the DSH sidebar, so the
live capture is cropped on the left by crop_left px (default 0) before scaling.
Both halves are scaled to the same width and top-aligned; a 34px header carries
the labels so the artifact is self-describing.
"""
import sys
from PIL import Image, ImageDraw, ImageFont

def font(size=13):
    for p in ("/System/Library/Fonts/Supplemental/Arial.ttf",
              "/System/Library/Fonts/Helvetica.ttc"):
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            continue
    return ImageFont.load_default()

def load(path, width, crop_left=0):
    im = Image.open(path).convert("RGB")
    if crop_left:
        im = im.crop((min(crop_left, im.width - 1), 0, im.width, im.height))
    ratio = width / im.width
    return im.resize((width, int(im.height * ratio)), Image.LANCZOS)

def main():
    args = sys.argv[1:]
    if len(args) < 5:
        print(__doc__)
        raise SystemExit(2)
    paper, live, out, plabel, llabel = args[:5]
    crop_left = int(args[5]) if len(args) > 5 else 0
    W, HDR, GAP = 700, 34, 12
    a, b = load(paper, W), load(live, W, crop_left)
    canvas = Image.new("RGB", (W * 2 + GAP * 3, HDR + max(a.height, b.height) + GAP * 2), (245, 245, 243))
    canvas.paste(a, (GAP, HDR + GAP))
    canvas.paste(b, (W + GAP * 2, HDR + GAP))
    dr = ImageDraw.Draw(canvas)
    dr.rectangle([0, 0, canvas.width, HDR], fill=(17, 17, 17))
    dr.text((GAP, 10), plabel, fill=(255, 255, 255), font=font(13))
    dr.text((W + GAP * 2, 10), llabel, fill=(255, 255, 255), font=font(13))
    dr.line([W + GAP + GAP // 2, 0, W + GAP + GAP // 2, canvas.height], fill=(214, 214, 211), width=1)
    canvas.save(out, "PNG", optimize=True)
    print(f"{out}  {canvas.width}x{canvas.height}")

if __name__ == "__main__":
    main()
