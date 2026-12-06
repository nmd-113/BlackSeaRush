"""Prepare the local POT textures from their downloaded source files."""
import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps


def save(image, destination):
    image.save(destination, quality=87, optimize=True, subsampling=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("downloads", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    diffuse_sources = {
        "asphalt": "asphalt_02_diff_1k.jpg",
        "concrete": "granular_concrete_diff_1k.jpg",
        "facade": "plaster_stone_wall_02_diff_1k.jpg",
        "metal": "rusty_corrugated_iron_diff_1k.jpg",
    }
    for name, source in diffuse_sources.items():
        image = Image.open(args.downloads / source).convert("RGB")
        # Preserve corrugation and stains while letting the scene supply the container paint.
        if name == "metal":
            image = ImageOps.colorize(ImageOps.grayscale(image), (83, 87, 90), (229, 224, 214))
        save(image.resize((512, 512), Image.Resampling.LANCZOS), args.output / f"{name}.jpg")
    hdr = cv2.imread(str(args.downloads / "industrial_sunset_puresky_1k.hdr"), cv2.IMREAD_UNCHANGED)[:, :, ::-1]
    sun = np.unravel_index(hdr.sum(axis=2).argmax(), hdr.shape[:2])
    # Rotate the panorama to put the sun west of the boulevard, at u=0.421.
    hdr = np.roll(hdr, int(hdr.shape[1] * .421) - sun[1], axis=1)
    exposed = hdr * np.array([1.13, .92, .86]) * .72
    rolled_off = 1 - np.exp(-exposed)
    srgb = np.where(rolled_off < .00313, rolled_off * 12.92, 1.055 * rolled_off ** (1 / 2.4) - .055)
    save(Image.fromarray(np.uint8(np.clip(srgb, 0, 1) * 255)), args.output / "sky.jpg")


if __name__ == "__main__":
    main()
