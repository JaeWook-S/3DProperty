"""Measures where each plan picture shows its unit, for the 집들이 sheets that draw furniture on it.

    uv run --no-project --with pillow python tools/house-tours/plan_image_boxes.py

Writes src/house-tours/plan-image-boxes.json: per plan key the picture's size and the pixel box
the model bounds map onto: the non-transparent pixels, or the hand-set box in
plan-image-adjust.json where the picture shows more than the unit.
"""
import json
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ADJUST = json.loads(Path(__file__).with_name("plan-image-adjust.json").read_text())


def main():
    plans = json.loads(subprocess.run(["node", "tools/house-tours/zone-data.mjs"], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    boxes = {}
    for plan in plans:
        image = Image.open(ROOT / plan["image"]).convert("RGBA")
        measured = image.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
        adjusted = plan["key"] in ADJUST
        boxes[plan["key"]] = {"size": list(image.size), "box": list(ADJUST[plan["key"]]["box"] if adjusted else measured), **({"adjusted": True} if adjusted else {})}
    target = ROOT / "src" / "house-tours" / "plan-image-boxes.json"
    target.write_text(json.dumps(boxes, indent=2) + "\n")
    print(target.relative_to(ROOT), len(boxes), "plans")


if __name__ == "__main__":
    main()
