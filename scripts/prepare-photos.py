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
# No. 22 in DSC_5046 overlaps the referee and another player. Trace the
# visible upper body in original pixels and cut above the foreground knee.
EDGE_22 = [
    (689, 332), (690, 316), (689, 307), (691, 293), (699, 278), (706, 269),
    (710, 261), (717, 258), (723, 254), (730, 253), (742, 249), (751, 251),
    (758, 249), (766, 251), (774, 255), (784, 260), (791, 264), (800, 271),
    (805, 278), (809, 289), (812, 303), (817, 310), (834, 317), (842, 323),
    (850, 330), (855, 339), (858, 351), (857, 366), (853, 379), (851, 395),
    (850, 390), (850, 376), (854, 364), (854, 347), (849, 336), (843, 330),
    (847, 343), (847, 351), (845, 367), (842, 362), (843, 373), (846, 383),
    (852, 398), (860, 404), (872, 408), (889, 409), (898, 412), (901, 416),
    (900, 421), (896, 416), (889, 415), (896, 420), (902, 425), (905, 435),
    (901, 430), (898, 428), (905, 440), (911, 449), (918, 465), (928, 475),
    (934, 479), (926, 475), (917, 468), (922, 481), (927, 489), (938, 499),
    (926, 492), (934, 503), (941, 511), (948, 515), (936, 509), (925, 499),
    (931, 510), (943, 526), (935, 519), (928, 513), (928, 526), (925, 532),
    (933, 550), (941, 570), (950, 589), (957, 603), (975, 629), (987, 645),
    (998, 662), (1009, 682), (1024, 718), (1034, 735), (1045, 749),
    (1062, 766), (1071, 773), (1074, 778), (1078, 792), (1087, 807),
    (1089, 813), (1089, 819), (1087, 825), (1085, 827), (1082, 826),
    (1079, 819), (1070, 811), (1059, 798), (1056, 793), (1055, 812),
    (1056, 828), (1055, 835), (1052, 836), (1049, 834), (1047, 827),
    (1047, 802), (1046, 792), (1039, 783), (1030, 775), (1023, 762),
    (1016, 756), (1011, 751), (1009, 744), (1003, 741), (1000, 735),
    (1002, 746), (996, 762), (993, 780), (987, 794), (980, 804),
    (965, 822), (955, 835), (945, 849), (937, 863), (932, 873),
    (925, 875), (915, 874), (903, 876), (891, 881), (881, 888),
    (900, 902), (914, 916), (924, 930), (931, 945), (942, 973),
    (952, 1005), (952, 1010), (874, 1010), (846, 961), (822, 927),
    (807, 899), (798, 880), (794, 871), (786, 876), (760, 895),
    (741, 908), (704, 929), (670, 950), (657, 964), (667, 990),
    (672, 1011), (585, 1011), (572, 989), (565, 969), (562, 952),
    (562, 935), (569, 915), (578, 898), (603, 866), (629, 831),
    (652, 806), (679, 782), (688, 769), (695, 760), (701, 755),
    (711, 750), (716, 746), (720, 739), (722, 730), (726, 726),
    (733, 727), (739, 731), (741, 727), (732, 719), (731, 714),
    (733, 709), (738, 708), (746, 710), (743, 704), (746, 698),
    (752, 691), (747, 677), (745, 668), (746, 649), (741, 639),
    (731, 621), (725, 610), (720, 598), (711, 587), (700, 577),
    (693, 566), (688, 553), (685, 537), (671, 553), (640, 584),
    (629, 593), (607, 604), (569, 624), (552, 630), (528, 639),
    (509, 646), (498, 650), (491, 650), (482, 646), (471, 647),
    (466, 644), (465, 641), (459, 639), (458, 635), (460, 631),
    (475, 625), (460, 629), (451, 633), (446, 632), (442, 628),
    (442, 623), (449, 619), (466, 612), (479, 609), (471, 606),
    (451, 604), (440, 606), (436, 605), (434, 599), (437, 596),
    (451, 594), (440, 591), (436, 587), (437, 584), (443, 583),
    (453, 586), (466, 591), (481, 593), (495, 605), (517, 596),
    (535, 586), (558, 570), (582, 550), (598, 539), (615, 531),
    (621, 526), (635, 506), (645, 492), (650, 476), (656, 454),
    (662, 440), (670, 430), (678, 413), (685, 407), (693, 404),
    (706, 402), (703, 385), (700, 373), (697, 368), (694, 359),
    (687, 347), (684, 339), (684, 334),
]
# Crop bounds provide clear space and keep the full ball and fingertips in frame.
BOUNDS = {
    5046: (410, 230, 1112, 1008),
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
    if shot == 5046:
        if frame.size != (1365, 2048):
            raise ValueError("The No. 22 matte requires the original DSC_5046")
        mask = polygon(frame.size, EDGE_22)
    else:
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
