#!/usr/bin/env python3
"""
make-hue-icons.py
Paints the launcher icons the colour wheel chooses from: two sets of 12 (24 in all, in assets/images/hue-icons/, named as
`hueIconNames()` in src/utils/accentColor.ts says: hue000.png ... for the dark set, monochromehue000.png ... for the light set).

A dark theme and a light theme make a hue into different colours (the app's own colours come from `accentColors` in
src/utils/accentColor.ts), so there is one set for each: Cyber's, on black, for every dark theme (Cyber, Ocean, Forest, Sunset), and
Monochrome's, on white, for every light one (Monochrome, Candy). Each set is the SYPH logo of that theme's own icon
(assets/images/Cyber.png, Monochrome.png: one flat logo colour on one flat background) recoloured to the accent the wheel gives.
Run it again only if a logo or the colour rules change:

    python3 scripts/make-hue-icons.py

Needs Python 3 with Pillow and numpy, and Node 22.18 or newer (it reads the TypeScript files directly).
The icons are 512 x 512: Android shrinks them to 192 at most.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "images"
OUT = IMAGES / "hue-icons"
SIZE = 512


def icon_sets():
    """{set id: {"dark": bool, "accents": [{name, hue, accent}]}} for the dark and the light set, from the TypeScript the app uses."""
    script = (
        "import('./src/utils/accentColor.ts').then((c) => {"
        "const out = {};"
        "out[c.DARK_ICON_SET] = { dark: true, accents: c.hueIconAccents(true) };"
        "out[c.LIGHT_ICON_SET] = { dark: false, accents: c.hueIconAccents(false) };"
        "console.log(JSON.stringify(out)); })"
    )
    done = subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True, text=True)
    if done.returncode != 0:
        sys.exit(f"could not read the icon sets and accents from the TypeScript files:\n{done.stderr}")
    return json.loads(done.stdout)


def hex_rgb(value):
    value = value.lstrip("#")
    return np.array([int(value[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float64)


def paint_set(theme, info):
    source = np.asarray(Image.open(IMAGES / f"{theme.capitalize()}.png").convert("RGB"), dtype=np.float64)
    h, w, _ = source.shape
    # The background is flat: the middle of the four corners. The logo colour is the flat colour furthest from it.
    corners = np.array([source[3, 3], source[3, w - 4], source[h - 4, 3], source[h - 4, w - 4]])
    background = np.median(corners, axis=0)
    distance = np.abs(source - background).sum(axis=2)
    logo = np.median(source[distance >= np.percentile(distance, 99)], axis=0)
    # How much of each pixel is logo (0 = background, 1 = logo colour). A smooth step removes the speckle the source image has
    # around its edges and keeps the soft edge of the shapes.
    span = logo - background
    amount = np.clip(((source - background) @ span) / float(span @ span), 0, 1)
    amount = np.clip((amount - 0.06) / (0.94 - 0.06), 0, 1)
    amount = amount * amount * (3 - 2 * amount)

    for entry in info["accents"]:
        accent = hex_rgb(entry["accent"])
        painted = background + amount[..., None] * (accent - background)
        image = Image.fromarray(np.clip(painted + 0.5, 0, 255).astype(np.uint8), "RGB").resize((SIZE, SIZE), Image.LANCZOS)
        image.save(OUT / f"{entry['name']}.png", optimize=True)
        print(f"{entry['name']:<18} hue {entry['hue']:>3}  {entry['accent']}  on #{''.join(f'{int(round(v)):02X}' for v in background)}")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    made = set()
    for theme, info in icon_sets().items():
        paint_set(theme, info)
        made.update(f"{entry['name']}.png" for entry in info["accents"])
    # Pictures from an earlier set that no longer exists (there used to be one set for each of the 6 themes) are removed.
    for old in sorted(OUT.glob("*.png")):
        if old.name not in made:
            old.unlink()
            print(f"removed {old.name}")


if __name__ == "__main__":
    main()
