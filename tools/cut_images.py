"""Turn the Flow originals in design/flow/ into the WebP files in img/.

    python tools/cut_images.py

- seafront.png: made smaller, kept whole.
- seafront-near.png: magenta cut out, then joined to its mirror image so it can repeat sideways without a seam.
- brown-*.png: magenta cut out, all the same height, hats lined up, feet on one line.
"""
import pathlib

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "design" / "flow", ROOT / "img"
BROWNS = ["brown-stand", "brown-walk-1", "brown-walk-2", "brown-walk-3", "brown-walk-4"]
BROWN_H = 640
SOLID, CLEAR = 30, 130   # how magenta a pixel is: below SOLID it stays, above CLEAR it goes


def cut(name):
    """The picture without its magenta, trimmed."""
    px = np.asarray(Image.open(SRC / f"{name}.png").convert("RGB")).astype(float)
    pink = np.minimum(px[..., 0], px[..., 2]) - px[..., 1]
    alpha = np.clip((CLEAR - pink) / (CLEAR - SOLID), 0, 1) * 255
    spill = np.clip(pink - 10, 0, None)   # pink left on the edges becomes grey
    px[..., 0] -= spill
    px[..., 2] -= spill
    img = Image.fromarray(np.dstack([px, alpha]).clip(0, 255).astype("uint8"), "RGBA")
    solid = alpha > 200
    ys = np.where(solid.sum(1) > 3)[0]
    xs = np.where(solid.sum(0) > 3)[0]
    return img.crop((int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1))


def save(img, name, quality):
    path = OUT / f"{name}.webp"
    img.save(path, quality=quality, method=6)
    print(f"{path.name}: {img.width}x{img.height}, {path.stat().st_size // 1024} KB")


OUT.mkdir(exist_ok=True)
save(Image.open(SRC / "seafront.png").convert("RGB").resize((1920, 1080), Image.LANCZOS), "seafront", 80)

strip = cut("seafront-near")
side, foot = round(strip.width * .03), round(strip.height * .06)   # the paint is torn at the picture's edges
strip = strip.crop((side, 0, strip.width - side, strip.height - foot))
strip = strip.resize((1600, round(strip.height * 1600 / strip.width)), Image.LANCZOS)
wide = Image.new("RGBA", (strip.width * 2, strip.height))
wide.paste(strip, (0, 0))
wide.paste(strip.transpose(Image.FLIP_LEFT_RIGHT), (strip.width, 0))
save(wide, "seafront-near", 80)

men = []
for name in BROWNS:
    man = cut(name)
    man = man.resize((round(man.width * BROWN_H / man.height), BROWN_H), Image.LANCZOS)
    hat = np.asarray(man)[: BROWN_H // 6, :, 3] > 200
    xs = np.where(hat.any(0))[0]
    men.append((name, man, int(xs[0] + xs[-1]) // 2))
left = max(hat for _, _, hat in men)
right = max(man.width - hat for _, man, hat in men)
for name, man, hat in men:
    box = Image.new("RGBA", (left + right, BROWN_H))
    box.paste(man, (left - hat, 0))
    save(box, name, 85)
