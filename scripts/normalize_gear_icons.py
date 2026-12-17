"""Normalize raw gear icons into uniform portrait icons (like the cards on other BD2 sites).

For every raw icon (png / webp / avif, any size, content floating in transparent padding):
  1. trim to the visible (non-transparent) pixels
  2. scale to fit inside a FRAME_W x FRAME_H portrait canvas (aspect ratio kept, orientation kept)
  3. center it on a transparent canvas
  4. save as WebP, keeping the ORIGINAL file stem (no renaming)

Tall items (swords, spears, bows) get the full height, wide items (pistols, gloves) get the full width.
Optional: --rotate-long also rotates very long, thin items onto the diagonal (off by default).

Usage:
  python normalize_gear_icons.py <input_dir> <output_dir> [--frame 128x192] [--sheet preview.png]
                                 [--overrides overrides.json] [--rotate-long]

overrides.json (optional) fixes individual files by stem:
  { "icon_equipment4101_61": "rotate", "icon_equipment9621_124": "keep", "icon_equipment1234_5": -30 }
  "rotate" = diagonal, "keep" = never rotate, a number = rotate by that many degrees (counter-clockwise).
"""
import argparse, json, math
from pathlib import Path
from PIL import Image

FRAME_W, FRAME_H = 128, 192   # output canvas (px); 2:3 portrait
FILL = 0.92                   # how much of the frame the item may use
ALPHA_CUT = 8                 # ignore near-invisible pixels
ELONGATION = 4.0              # (--rotate-long only) long/short axis spread that counts as "long and thin"
MIN_ROTATION = 15             # (--rotate-long only) skip rotations smaller than this
TARGET_ANGLE = 45             # (--rotate-long only) "/" diagonal
EXTS = {".png", ".webp", ".avif"}

def trim(im):
    box = im.getchannel("A").point(lambda a: 255 if a > ALPHA_CUT else 0).getbbox()
    if box is None:
        raise ValueError("fully transparent")
    return im.crop(box)

def long_axis(im):
    small = im.copy(); small.thumbnail((128, 128))
    a = small.getchannel("A").load()
    pts = [(x, -y) for y in range(small.height) for x in range(small.width) if a[x, y] > ALPHA_CUT]
    n = len(pts)
    mx = sum(p[0] for p in pts) / n; my = sum(p[1] for p in pts) / n
    sxx = sum((p[0]-mx)**2 for p in pts) / n
    syy = sum((p[1]-my)**2 for p in pts) / n
    sxy = sum((p[0]-mx)*(p[1]-my) for p in pts) / n
    tr, det = sxx + syy, sxx*syy - sxy*sxy
    disc = math.sqrt(max(tr*tr/4 - det, 0))
    l1, l2 = tr/2 + disc, max(tr/2 - disc, 1e-9)
    return math.sqrt(l1 / l2), 0.5 * math.degrees(math.atan2(2*sxy, sxx - syy))

def fold(angle):
    angle = (angle + 90) % 180 - 90
    return angle if angle > -90 else 90

def normalize(src, dst, override=None, rotate_long=False):
    im = trim(Image.open(src).convert("RGBA"))
    elong, theta = long_axis(im)
    rot = 0
    if override == "keep":
        rot = 0
    elif override == "rotate":
        rot = fold(TARGET_ANGLE - theta)
    elif isinstance(override, (int, float)):
        rot = override
    elif rotate_long and elong >= ELONGATION:
        rot = fold(TARGET_ANGLE - theta)
        if abs(rot) < MIN_ROTATION:
            rot = 0
    if rot:
        im = trim(im.rotate(rot, resample=Image.BICUBIC, expand=True))
    scale = min(FRAME_W * FILL / im.width, FRAME_H * FILL / im.height)
    im = im.resize((max(1, round(im.width*scale)), max(1, round(im.height*scale))), Image.LANCZOS)
    canvas = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
    canvas.paste(im, ((FRAME_W-im.width)//2, (FRAME_H-im.height)//2), im)
    canvas.save(dst, "WEBP", quality=90)
    return elong, rot

def contact_sheet(files, path, cols=8, bg=(28, 31, 36)):
    rows = math.ceil(len(files) / cols)
    sheet = Image.new("RGB", (cols*(FRAME_W+12)+12, rows*(FRAME_H+12)+12), bg)
    for i, f in enumerate(files):
        im = Image.open(f).convert("RGBA")
        sheet.paste(im, (12 + (i % cols)*(FRAME_W+12), 12 + (i // cols)*(FRAME_H+12)), im)
    sheet.save(path)

def main():
    global FRAME_W, FRAME_H
    ap = argparse.ArgumentParser()
    ap.add_argument("input"); ap.add_argument("output")
    ap.add_argument("--frame", default=f"{FRAME_W}x{FRAME_H}")
    ap.add_argument("--sheet"); ap.add_argument("--overrides")
    ap.add_argument("--rotate-long", action="store_true")
    args = ap.parse_args()
    FRAME_W, FRAME_H = (int(v) for v in args.frame.lower().split("x"))
    overrides = json.load(open(args.overrides)) if args.overrides else {}
    out = Path(args.output); out.mkdir(parents=True, exist_ok=True)
    done = []
    for src in sorted(p for p in Path(args.input).iterdir() if p.suffix.lower() in EXTS):
        try:
            elong, rot = normalize(src, out / f"{src.stem}.webp", overrides.get(src.stem), args.rotate_long)
            done.append(out / f"{src.stem}.webp")
            print(f"{src.stem}: elongation {elong:.1f}, rotated {rot:+.0f} deg")
        except Exception as e:
            print(f"skip {src.name}: {e}")
    if args.sheet and done:
        contact_sheet(done, args.sheet)

if __name__ == "__main__":
    main()
