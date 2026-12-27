"""Prepare the 2026–27 team photos at native resolution. Keep originals untouched."""

import argparse
import io
import json
import os
import subprocess
from functools import cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".local/photos"
ART = ROOT / "public/images/players"
SET = json.loads((ROOT / "src/lib/photo-set.json").read_text())["players"]

# Manual mattes in original image coordinates. Keep the foreground player only.
# Trace the hair and uniform against the second white jersey in DSC_5224.
EDGE_22 = [
    (650, 365),
    (920, 365),
    (939, 425),
    (949, 430),
    (955, 435),
    (961, 441),
    (969, 451),
    (973, 460),
    (975, 470),
    (978, 477),
    (984, 479),
    (985, 482),
    (995, 485),
    (1005, 490),
    (1016, 498),
    (1025, 506),
    (1036, 523),
    (1046, 540),
    (1052, 558),
    (1057, 580),
    (1059, 600),
    (1057, 588),
    (1060, 610),
    (1066, 625),
    (1057, 610),
    (1055, 600),
    (1058, 619),
    (1065, 635),
    (1076, 650),
    (1060, 633),
    (1051, 615),
    (1056, 631),
    (1068, 649),
    (1093, 676),
    (1060, 646),
    (1073, 661),
    (1050, 646),
    (1057, 666),
    (1059, 682),
    (1055, 695),
    (1048, 702),
    (1053, 690),
    (1054, 678),
    (1050, 667),
    (1051, 681),
    (1047, 653),
    (1039, 650),
    (1037, 668),
    (1036, 690),
    (1035, 702),
    (1044, 737),
    (1049, 765),
    (1052, 791),
    (1056, 813),
    (1058, 822),
    (1055, 838),
    (1050, 852),
    (1063, 865),
    (1074, 887),
    (1080, 906),
    (1085, 936),
    (1089, 974),
    (1087, 1020),
    (650, 1020),
    (650, 790),
    (768, 778),
    (777, 774),
    (813, 774),
    (810, 795),
    (650, 795),
]
# Crop bounds provide clear space and keep the full ball and fingertips in frame.
BOUNDS = {
    5224: (671, 402, 1105, 964),
    5228: (530, 148, 1268, 1365),
    5007: (143, 188, 1014, 1885),
    5143: (168, 657, 995, 2048),
    5013: (300, 510, 1132, 1860),
    4991: (355, 443, 905, 1350),
}


def polygon(size, points):
    # Antialias at the source size, with a subpixel feather on hand-masked seams.
    x, y = zip(*points)
    dx, dy = min(x), min(y)
    raster = Image.new("L", ((max(x) - dx + 1) * 3, (max(y) - dy + 1) * 3))
    ImageDraw.Draw(raster).polygon([(3 * (x - dx), 3 * (y - dy)) for x, y in points], fill=255)
    out = Image.new("L", size)
    out.paste(raster.resize((raster.width // 3, raster.height // 3), Image.Resampling.LANCZOS), (dx, dy))
    return out.filter(ImageFilter.GaussianBlur(0.72))


def isolate(mask, shot):
    alpha = mask.convert("L").point(lambda v: 0 if v < 5 else 255 if v > 250 else v)
    if shot == 5224:
        alpha = ImageChops.multiply(alpha, polygon(mask.size, EDGE_22))
        # The teammate's jersey is visible below the ponytail and behind the neck.
        for gap in [
            [(957, 536), (974, 524), (976, 540), (980, 553), (969, 555), (958, 553)],
            [(1028, 661), (1030, 697), (1036, 723), (1033, 683), (1032, 660)],
            [(752, 771), (772, 773), (784, 773), (805, 773), (812, 773), (813, 798), (747, 798)],
        ]:
            alpha = ImageChops.subtract(alpha, polygon(mask.size, gap))
    if shot == 5228:
        alpha = ImageChops.multiply(
            alpha,
            polygon(
                mask.size,
                [
                    (490, 90),
                    (1240, 90),
                    (1240, 909),
                    (1174, 1090),
                    (1191, 1163),
                    (1206, 1232),
                    (1223, 1301),
                    (1248, 1365),
                    (490, 1365),
                ],
            ),
        )
    return alpha


def develop(rgb, studio):
    """Neutralize color spill on white uniforms. Preserve the source grain and skin."""
    data = np.asarray(rgb, dtype=np.float32) / 255
    light = (data @ np.array([0.2126, 0.7152, 0.0722], np.float32))[:, :, None]
    if studio:
        # Cool studio light casts violet on the whites of the jerseys.
        near_white = np.clip((light - 0.51) * 3.2, 0, 1) * np.clip(
            1.5 - np.ptp(data, axis=2)[:, :, None] * 6.0, 0, 1
        )
        data += near_white * np.array([0.002, 0.035, -0.012], np.float32)
        data = (data - 0.48) * 1.032 + 0.49
    else:
        # Keep the arena's warm light, open up its midtones slightly.
        if np.mean(np.abs(data[:, :, 0] - data[:, :, 2])) > 0.025:
            data *= np.array([1, 1.023, 1.06], np.float32)
        data = data + 0.18 * light * (1 - light)
        data = (data - 0.37) * 1.055 + 0.37
    result = Image.fromarray(np.clip(data * 255 + 0.5, 0, 255).astype("uint8"))
    return result.filter(ImageFilter.UnsharpMask(radius=0.85, percent=36, threshold=5))


@cache
def segmenter():
    from rembg import new_session

    return new_session("birefnet-general", providers=["CPUExecutionProvider"])


def prepare(root, player, kind, shot):
    source = root / (f"Headshots/_RJ8{shot}.jpg" if kind == "studio" else f"Highlights/DSC_{shot}.jpg")
    original = Image.open(source)
    frame = ImageOps.exif_transpose(original).convert("RGB")
    # Preserve the photographer and copyright, never export location or device data.
    exif = Image.Exif()
    for tag in (315, 33432):
        if tag in original.getexif():
            exif[tag] = original.getexif()[tag]
    mask_name = CACHE / f"masks/{shot}.png"
    if not mask_name.exists():
        segmenter().predict(frame)[0].save(mask_name)
    mask = Image.open(mask_name)
    if mask.size != frame.size:
        raise ValueError(f"Wrong mask size for {source.name}")
    mask = isolate(mask, shot)
    if shot in BOUNDS:
        frame, mask = frame.crop(BOUNDS[shot]), mask.crop(BOUNDS[shot])
    cut = develop(frame, kind == "studio")
    cut.putalpha(mask)
    # Remove RGB information outside the matte, including surrounding bystanders.
    cut.paste((0, 0, 0, 0), (0, 0, *cut.size), mask.point(lambda v: 0 if v else 255))
    cut.info.clear()
    name = player + ("-game" if kind == "game" else "")
    credit = {"exif": exif.tobytes()} if len(exif) else {}
    cut.save(CACHE / f"masters/{name}.png", **credit)
    cut.save(ART / f"{name}.webp", quality=96, alpha_quality=100, method=6, **credit)
    if kind == "studio":
        cut.resize((480, 600), Image.Resampling.LANCZOS).save(
            ART / f"{name}-sm.webp", quality=91, alpha_quality=100, method=6, **credit
        )
    print(name, cut.size, flush=True)


def prepare_replay(root):
    # Keep the photographer's full frame. The phone and desktop crops are in CSS.
    source = root / "Highlights/DSC_5195.jpg"
    photo = subprocess.check_output(["jpegtran", "-copy", "icc", "-optimize", "-progressive", source])
    with Image.open(source) as original, Image.open(io.BytesIO(photo)) as exported:
        if original.size != exported.size or original.tobytes() != exported.tobytes():
            raise ValueError(f"Replay export changed the pixels in {source.name}")
        if original.info.get("icc_profile") != exported.info.get("icc_profile"):
            raise ValueError("Replay export changed the color profile")
        print("at-the-line", exported.size, flush=True)
    (ART.parent / "at-the-line.jpg").write_bytes(photo)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Original Headshots and Highlights parent directory")
    parser.add_argument("--replay-only", action="store_true", help="Rebuild just the homepage history photo")
    parser.add_argument("ids", nargs="*", help="Optionally rebuild just these roster IDs")
    args = parser.parse_args()
    if args.replay_only:
        if args.ids:
            parser.error("--replay-only cannot be combined with player IDs")
        prepare_replay(args.folder)
        raise SystemExit
    os.environ.setdefault("U2NET_HOME", str(CACHE / "models"))
    os.environ.setdefault("OMP_NUM_THREADS", "6")
    for folder in (ART, CACHE / "masks", CACHE / "masters"):
        folder.mkdir(parents=True, exist_ok=True)
    for player in args.ids or SET:
        for kind, shot in SET[player].items():
            prepare(args.folder, player, kind, shot)
