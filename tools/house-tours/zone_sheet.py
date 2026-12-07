"""Draws each plan's image with its model rooms, openings and planning zones on top.

Used while writing a plan's row in src/concepts/unit-zones.js and to check that the plan image
lines up with the model (the 다른 세대 sheet draws furniture on the same image).

    uv run --no-project --with pillow python tools/house-tours/zone_sheet.py [key-substring] [--tour ID]

Writes runtime/house-tours/zone-sheets/<key>.png. Model metres map onto the image by its
content box (non-transparent pixels) and the model bounds.
"""
import json
import math
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "runtime" / "house-tours" / "zone-sheets"
ZONE_COLORS = {"Living front": (220, 60, 60), "Kitchen": (230, 150, 20), "Bedroom west": (40, 120, 220),
               "Bedroom center": (20, 160, 120), "Master bedroom": (150, 60, 200), "Bedroom 3": (90, 90, 90)}


ADJUST = json.loads((Path(__file__).with_name("plan-image-adjust.json")).read_text())


def content_box(image, key=None):
    """The pixels the model bounds map onto: the non-transparent box, unless the plan has its own."""
    if key in ADJUST:
        return tuple(ADJUST[key]["box"])
    return image.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    tour = sys.argv[sys.argv.index("--tour") + 1] if "--tour" in sys.argv else None
    if tour and tour in args:
        args.remove(tour)
    command = ["node", "tools/house-tours/zone-data.mjs"] + ([tour] if tour else [])
    plans = json.loads(subprocess.run(command, cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    OUT.mkdir(parents=True, exist_ok=True)
    font = ImageFont.load_default()
    for plan in plans:
        if args and not any(a in plan["key"] for a in args):
            continue
        source = Image.open(ROOT / plan["image"]).convert("RGBA")
        scale = max(1, round(1100 / max(source.size)))
        box = content_box(source, plan["key"])
        image = Image.new("RGBA", (source.width * scale, source.height * scale), (255, 255, 255, 255))
        image.alpha_composite(source.resize(image.size, Image.LANCZOS))
        draw = ImageDraw.Draw(image, "RGBA")
        xs = [p[0] for r in plan["rooms"] for p in r["polygon"]]
        zs = [p[1] for r in plan["rooms"] for p in r["polygon"]]
        x0, z0, x1, z1 = plan["bounds"] or [min(xs), min(zs), max(xs), max(zs)]
        sx, sz = (box[2] - box[0]) * scale / (x1 - x0), (box[3] - box[1]) * scale / (z1 - z0)

        def px(x, z):
            return (box[0] * scale + (x - x0) * sx, box[1] * scale + (z - z0) * sz)

        for room in plan["rooms"]:
            draw.polygon([px(*p) for p in room["polygon"]], outline=(0, 0, 0, 200))
            bx0, bz0, bx1, bz1 = room["bounds"]
            draw.text(px(bx0 + 0.1, bz0 + 0.1), f'{room["id"]} {bx0:.2f},{bz0:.2f} {bx1:.2f},{bz1:.2f}', fill=(0, 0, 0, 255), font=font)
        for opening in plan["openings"]:
            cx, cz = opening["center"]
            half = opening["width"] / 2
            ends = [(cx - half, cz), (cx + half, cz)] if opening["axis"] == "x" else [(cx, cz - half), (cx, cz + half)]
            color = (230, 30, 30, 255) if opening["kind"] == "door" else (30, 90, 230, 255)
            draw.line([px(*ends[0]), px(*ends[1])], fill=color, width=5)
            draw.text(px(cx, cz), opening["id"].replace("sliding", "sl").replace("window", "w").replace("door", "d"), fill=color, font=font)
        for zone in plan["zones"]:
            zx0, zz0, zx1, zz1 = zone["bounds"]
            color = ZONE_COLORS.get(zone["id"], (0, 0, 0))
            draw.rectangle([px(zx0, zz0), px(zx1, zz1)], outline=color + (255,), fill=color + (40,), width=3)
            turn = "".join(k[0] if k != "swap" else "S" for k, v in zone["turn"].items() if v) or "-"
            draw.text(px(zx0 + 0.1, (zz0 + zz1) / 2), f'{zone["id"]} [{turn}]', fill=color + (255,), font=font)
        for item in plan["placements"]:
            c, s = math.cos(item["angle"]), math.sin(item["angle"])
            hw, hd = item["width"] / 2, item["depth"] / 2
            corners = [(item["x"] + dx * c + dz * s, item["z"] - dx * s + dz * c) for dx, dz in ((-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd))]
            draw.polygon([px(*p) for p in corners], outline=(0, 0, 0, 255), fill=(60, 60, 60, 110))
            # The front edge (local +z) in white.
            draw.line([px(*corners[2]), px(*corners[3])], fill=(255, 255, 255, 255), width=3)
            draw.text(px(item["x"] - hw * 0.8, item["z"]), item["kind"], fill=(0, 0, 0, 255), font=font)
        # Metre grid ticks along the top and left edges of the model bounds.
        for metre in range(int(math.floor(x0)), int(math.ceil(x1)) + 1):
            draw.text(px(metre, z0 - 0.0), str(metre), fill=(120, 0, 120, 255), font=font)
        for metre in range(int(math.floor(z0)), int(math.ceil(z1)) + 1):
            draw.text(px(x0, metre), str(metre), fill=(120, 0, 120, 255), font=font)
        path = OUT / f'{plan["key"]}{"-" + tour if tour else ""}.png'
        image.convert("RGB").save(path)
        print(path.relative_to(ROOT), "image", source.size, "box", box, f"aspect {(box[2]-box[0])/(box[3]-box[1]):.3f} model {(x1-x0)/(z1-z0):.3f}")


if __name__ == "__main__":
    main()
