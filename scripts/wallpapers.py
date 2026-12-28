"""Assemble the two team posters from the same cutouts that appear on the roster."""

import base64
import json
import sys
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / "public/images"
COLLECTION = json.loads((ROOT / "src/lib/photo-set.json").read_text())
PLAYERS = COLLECTION["players"]
LINEUP = COLLECTION["teamLineup"]
TYPE = {k: Image.open(BytesIO(base64.b64decode(v))).convert("RGBA") for k, v in json.load(sys.stdin).items()}
MARK = TYPE["mark"]
LANCZOS = Image.Resampling.LANCZOS


def shade(canvas, stops, color="#0c090c"):
    steps = np.interp(np.arange(canvas.height), *zip(*stops))
    alpha = Image.fromarray((steps[:, None] * 255).astype("uint8")).resize(canvas.size)
    canvas.paste(color, (0, 0, *canvas.size), alpha)


def layer(canvas, image, x, y, width, shadow=0):
    lettering = image is MARK
    h = round(image.height * width / image.width)
    image = image.resize((width, h), LANCZOS)
    point = (round(x - width / 2), y)
    if shadow:
        silhouette = Image.new("L", canvas.size)
        silhouette.paste(image.getchannel("A"), (point[0], point[1] + 4))
        canvas.paste(
            "#140508",
            (0, 0, *canvas.size),
            silhouette.filter(ImageFilter.GaussianBlur(shadow)).point(lambda v: v * 0.73),
        )
    if lettering:
        ink = image.getchannel("A").filter(ImageFilter.MaxFilter(9))
        canvas.paste("#110b0b", (point[0], point[1] + 3, point[0] + width, point[1] + 3 + h), ink)
    canvas.alpha_composite(image, point)


def has_headshot(player):
    return "studio" in PLAYERS[player] or player in COLLECTION["submittedPortraits"]


def portrait(player, tone):
    variant = "" if has_headshot(player) else "-game"
    photo = Image.open(IMAGES / f"players/{player}{variant}.webp").convert("RGBA")
    if tone:
        original_alpha = photo.getchannel("A")
        warm = ImageOps.colorize(photo.convert("L"), black="#170609", white="#ffe5d9", mid="#c24e51")
        photo = Image.blend(photo.convert("RGB"), warm, tone).convert("RGBA")
        photo.putalpha(original_alpha)
    shade_alpha = np.interp(np.arange(photo.height) / photo.height, [0.47, 0.70, 0.87, 1], [1, 0.92, 0.38, 0])
    alpha = np.asarray(photo.getchannel("A")) * shade_alpha[:, None]
    photo.putalpha(Image.fromarray(alpha.astype("uint8")))
    return photo


def poster(kind, size, rows, word, shadows):
    w = size[0]
    mobile = kind == "phone"
    gym = Image.open(IMAGES / "arena.webp").convert("RGB")
    canvas = ImageOps.fit(gym, size, method=LANCZOS, centering=(0.643 if mobile else 0.86, 0.5))
    canvas = ImageEnhance.Brightness(canvas).enhance(0.9).convert("RGBA")
    shade(canvas, shadows)
    ids = [name for row, _ in rows for _, _, _, name in row]
    assert sorted(ids) == sorted(PLAYERS), "Every player must appear exactly once"
    assert all(has_headshot(player) for player in ids), "Team wallpapers require a headshot for every player"
    for row, tone in rows:
        for x, y, width, name in row:
            layer(canvas, portrait(name, tone), x, y, width, 14)
    if mobile:
        # The roster thumbnail has less space above and below the players.
        preview = canvas.crop((1, 528, 1289, 2138))
        layer(preview, MARK, 644, 1046, 766, shadow=16)
        preview.convert("RGB").resize((640, 800), LANCZOS).save(
            IMAGES / "team-grid.webp", quality=91, method=6
        )
    layer(canvas, MARK, w // 2, *word, shadow=19)
    rgb = canvas.convert("RGB")
    rgb.save(IMAGES / f"belfry-team-{kind}.jpg", quality=95, optimize=True, subsampling=0)
    print(kind, *size, len(ids), "players")


def row(people, positions):
    # Paint the outside shoulders first and keep the center in front.
    placed = [(*coords, player) for player, coords in zip(people, positions, strict=True)]
    return sorted(placed, key=lambda item: -abs(item[0] - (placed[0][0] + placed[-1][0]) / 2))


poster(
    "desktop",
    (2560, 1440),
    [
        (
            row(LINEUP[::2], [
                (215, 74, 521), (642, 57, 525), (1068, 14, 563),
                (1493, 30, 538), (1946, 70, 547), (2350, 88, 526),
            ]),
            0.17,
        ),
        (
            row(LINEUP[1::2], [
                (425, 361, 591), (850, 331, 586), (1285, 285, 637),
                (1710, 309, 605), (2125, 385, 571),
            ]),
            0,
        ),
    ],
    (650, 965),
    [(0, 0.38), (370, 0.08), (814, 0.35), (1040, 0.1), (1440, 0.48)],
)

poster(
    "phone",
    (1290, 2796),
    [
        (
            row(LINEUP[:2] + LINEUP[-2:], [
                (173, 625, 442), (476, 575, 448), (813, 575, 448), (1110, 625, 442),
            ]),
            0.23,
        ),
        (
            row(LINEUP[2:4] + LINEUP[-4:-2], [
                (168, 973, 443), (472, 932, 480), (819, 900, 480), (1098, 951, 461),
            ]),
            0.1,
        ),
        (
            row(LINEUP[4:7], [(253, 1282, 527), (645, 1237, 558), (1036, 1300, 527)]),
            0,
        ),
    ],
    (1640, 1190),
    [(0, 0.84), (320, 0.56), (850, 0.08), (1550, 0.1), (2130, 0.18), (2796, 0.80)],
)


def lock_screens():
    # Keep the upper fifth of each portrait clear for the lock-screen clock.
    size = (1290, 2796)
    bg = ImageOps.fit(Image.open(IMAGES / "arena.webp"), size, method=LANCZOS, centering=(0.65, 0.5)).convert(
        "RGBA"
    )
    shade(bg, [(0, 0.83), (580, 0.26), (1200, 0.04), (2180, 0.29), (2796, 0.78)])
    for player in PLAYERS:
        canvas = bg.copy()
        layer(canvas, TYPE[player], 645, 538, 1290, 12)
        action = not has_headshot(player)
        layer(
            canvas,
            portrait(player, 0),
            622 if action else 645,
            824 if action else 777,
            958 if action else 1152,
            26,
        )
        shade(canvas, [(1500, 0), (1750, 0.4), (1900, 0.55), (2190, 0)])
        layer(canvas, MARK, 645, 1660, 1100, 14)
        dest = IMAGES / f"players/{player}-phone.jpg"
        canvas.convert("RGB").save(dest, quality=94, subsampling=0, optimize=True)
    print(len(PLAYERS), "player wallpapers")


lock_screens()
