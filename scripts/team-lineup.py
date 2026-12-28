"""Make the two season header crops from the reviewed, transparent player headshots."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / "public/images"
COLLECTION = json.loads((ROOT / "src/lib/photo-set.json").read_text())
ORDER = COLLECTION["teamLineup"]
# Eye position in the full-sized source, then portrait widths for the two crops.
PORTRAITS = {
    "riley-porter": (472, 294, 583, 514),
    "arionna-smith": (473, 289, 605, 588),
    "addison-marcum": (465, 262, 561, 505),
    "kami-dillon": (481, 262, 580, 556),
    "macee-lester": (483, 273, 638, 552),
    "lexi-mapes": (467, 289, 666, 614),
    "lillie-mccoy": (462, 244, 600, 511),
    "kiera-woolum": (485, 295, 636, 601),
    "jordyn-neal": (439, 287, 608, 525),
    "kadence-chapman": (496, 263, 563, 539),
    "kylie-rogers": (463, 274, 611, 511),
}
# Interleave the rows so a phone keeps the same left-to-right order as the wide crop.
WIDE = list(zip(ORDER, [245, 229, 207, 191, 185, 179, 182, 203, 209, 224, 240], strict=True))
BACK = list(zip(ORDER[::2], [166, 144, 137, 133, 152, 164], strict=True))
FRONT = list(zip(ORDER[1::2], [353, 330, 325, 341, 348], strict=True))


def cutout(name, width, back):
    src = Image.open(IMAGES / "players" / (name + ".webp"))
    assert src.size == (960, 1200) and src.mode == "RGBA"
    src = src.resize((width, round(width * 1.25)), Image.Resampling.LANCZOS)
    alpha = src.getchannel("A")
    photo = ImageEnhance.Color(src.convert("RGB")).enhance(0.71 if back else 0.83)
    # A soft red edge from behind links the cutouts to the arena lights.
    edge = np.maximum(0, np.asarray(alpha, dtype=float) - np.asarray(alpha.filter(ImageFilter.GaussianBlur(13))))
    rgb = (np.asarray(photo, dtype=float) - 110) * 1.065 + 108
    rgb *= 0.91 if back else 1
    rgb += edge[:, :, None] * np.array([0.56, 0.025, 0.05])
    photo = Image.fromarray(rgb.clip(0, 255).astype("uint8"))
    photo.putalpha(alpha)
    return photo


def render(file, size, rows):
    image = Image.new("RGBA", size)
    ids = [name for row, _, _ in rows for name, _ in row]
    assert sorted(ids) == sorted(COLLECTION["players"]), "Each player needs exactly one headshot"
    for row, spacing, back in rows:
        # Lay the outside shoulders down first so everyone faces the camera unobstructed.
        center = (len(row) - 1) / 2
        for index in sorted(range(len(row)), key=lambda i: -abs(i - center)):
            name, y = row[index]
            anchor_x, anchor_y, wide, compact = PORTRAITS[name]
            width = wide if len(rows) == 1 else compact
            portrait = cutout(name, width, back)
            left = round(size[0] / 2 + (index - center) * spacing - anchor_x * width / 960)
            top = round(y - anchor_y * width / 960)
            shade = Image.new("RGBA", portrait.size, "#15040a")
            shade.putalpha(portrait.getchannel("A").filter(ImageFilter.GaussianBlur(17)).point(lambda a: a * 0.57))
            image.alpha_composite(shade, (left, top + 6))
            image.alpha_composite(portrait, (left, top))
    image.save(IMAGES / file, quality=92, method=6, alpha_quality=95)


if __name__ == "__main__":
    render("lineup-wide.webp", (2688, 690), [(WIDE, 231, False)])
    render("lineup-compact.webp", (1536, 720), [(BACK, 232, True), (FRONT, 242, False)])
