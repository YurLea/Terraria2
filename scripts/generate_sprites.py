"""Create the first original pixel-art PNG sprite set without external art tooling.

The project can later replace these files with hand-authored artwork while keeping
identical filenames and anchors. Every sprite is deliberately drawn on a tiny grid
with nearest-neighbour pixels and transparent backgrounds.
"""

from __future__ import annotations

import struct
import zlib
from pathlib import Path
from typing import Iterable, Sequence

OUT = Path(__file__).resolve().parents[1] / "public" / "assets" / "sprites"

Color = tuple[int, int, int, int]
PixelGrid = list[list[Color]]
TRANSPARENT: Color = (0, 0, 0, 0)


def rgba(hex_value: str, alpha: int = 255) -> Color:
    value = hex_value.removeprefix("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16), alpha)


def grid(width: int, height: int) -> PixelGrid:
    return [[TRANSPARENT for _ in range(width)] for _ in range(height)]


def rect(pixels: PixelGrid, x0: int, y0: int, x1: int, y1: int, color: Color) -> None:
    height = len(pixels)
    width = len(pixels[0])
    for y in range(max(0, y0), min(height, y1)):
        for x in range(max(0, x0), min(width, x1)):
            pixels[y][x] = color


def pixel(pixels: PixelGrid, x: int, y: int, color: Color) -> None:
    if 0 <= y < len(pixels) and 0 <= x < len(pixels[0]):
        pixels[y][x] = color


def hline(pixels: PixelGrid, x0: int, x1: int, y: int, color: Color) -> None:
    rect(pixels, x0, y, x1 + 1, y + 1, color)


def png_chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def save_png(path: Path, pixels: PixelGrid) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    width = len(pixels[0])
    height = len(pixels)
    raw = bytearray()
    for row in pixels:
        raw.append(0)  # PNG filter: none. Pixel art should remain exact.
        for r, g, b, a in row:
            raw.extend((r, g, b, a))

    header = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    path.write_bytes(header + png_chunk(b"IHDR", ihdr) + png_chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + png_chunk(b"IEND", b""))


def player() -> PixelGrid:
    p = grid(16, 24)
    dark = rgba("#111927")
    suit = rgba("#293b50")
    hair = rgba("#5d2e35")
    hair_light = rgba("#7e3b3a")
    skin = rgba("#d89468")
    skin_light = rgba("#f1b17d")
    teal = rgba("#51c1ae")
    mint = rgba("#8de7c4")
    visor = rgba("#162235")
    metal = rgba("#6c8290")

    rect(p, 4, 7, 12, 20, dark)
    rect(p, 5, 19, 8, 24, dark)
    rect(p, 9, 19, 13, 24, dark)
    rect(p, 5, 3, 12, 10, skin)
    rect(p, 6, 5, 12, 10, skin_light)
    rect(p, 4, 2, 12, 5, hair)
    rect(p, 3, 4, 6, 8, hair_light)
    rect(p, 10, 5, 12, 8, rgba("#2b2030"))
    rect(p, 5, 10, 12, 13, visor)
    rect(p, 4, 11, 12, 14, teal)
    rect(p, 5, 11, 10, 12, mint)
    rect(p, 3, 14, 6, 19, suit)
    rect(p, 10, 14, 13, 19, suit)
    rect(p, 3, 16, 5, 20, metal)
    rect(p, 11, 16, 13, 20, metal)
    rect(p, 3, 20, 7, 24, dark)
    rect(p, 9, 20, 13, 24, dark)
    rect(p, 12, 13, 13, 16, mint)
    return p


def meadow_tree() -> PixelGrid:
    p = grid(32, 48)
    trunk_dark = rgba("#2a2730")
    trunk = rgba("#72513f")
    trunk_light = rgba("#a87851")
    bark_signal = rgba("#58b8a1")
    leaf_dark = rgba("#284b47")
    leaf = rgba("#4e8050")
    leaf_light = rgba("#78aa5a")
    leaf_high = rgba("#a7cb6b")

    # Trunk and branches sit behind the crown.
    rect(p, 13, 20, 20, 48, trunk_dark)
    rect(p, 15, 19, 19, 48, trunk)
    rect(p, 16, 25, 18, 45, trunk_light)
    rect(p, 10, 22, 17, 27, trunk_dark)
    rect(p, 16, 22, 23, 25, trunk_dark)
    rect(p, 11, 23, 16, 25, trunk)
    rect(p, 18, 22, 22, 24, trunk_light)
    rect(p, 16, 34, 18, 38, bark_signal)

    # Chunky, asymmetrical canopy.
    rect(p, 8, 2, 24, 6, leaf_dark)
    rect(p, 4, 5, 28, 13, leaf_dark)
    rect(p, 2, 10, 30, 23, leaf_dark)
    rect(p, 6, 21, 27, 31, leaf_dark)
    rect(p, 9, 28, 23, 34, leaf_dark)
    rect(p, 9, 4, 23, 9, leaf)
    rect(p, 6, 8, 27, 16, leaf)
    rect(p, 5, 13, 27, 23, leaf)
    rect(p, 9, 21, 24, 29, leaf)
    rect(p, 12, 28, 21, 32, leaf)
    rect(p, 9, 5, 14, 8, leaf_light)
    rect(p, 5, 11, 11, 15, leaf_light)
    rect(p, 15, 8, 23, 12, leaf_light)
    rect(p, 11, 16, 17, 20, leaf_light)
    rect(p, 20, 14, 26, 18, leaf_light)
    rect(p, 8, 18, 12, 21, leaf_high)
    rect(p, 17, 24, 22, 27, leaf_high)
    rect(p, 23, 10, 26, 12, leaf_high)
    rect(p, 2, 16, 5, 20, leaf_dark)
    rect(p, 26, 21, 29, 25, leaf_dark)
    pixel(p, 25, 7, bark_signal)
    pixel(p, 26, 7, bark_signal)
    return p


def frost_tree() -> PixelGrid:
    p = grid(32, 52)
    outline = rgba("#27354d")
    trunk = rgba("#5b5360")
    trunk_light = rgba("#8b7b7b")
    pine = rgba("#385d6b")
    pine_mid = rgba("#4e8290")
    snow = rgba("#d8f2ed")
    snow_shadow = rgba("#9cc9d0")
    signal = rgba("#87e1cf")

    rect(p, 14, 18, 19, 52, outline)
    rect(p, 16, 18, 18, 52, trunk)
    rect(p, 17, 25, 18, 46, trunk_light)
    rect(p, 10, 27, 17, 30, outline)
    rect(p, 16, 26, 23, 29, outline)
    rect(p, 11, 28, 16, 29, trunk)
    rect(p, 18, 27, 22, 28, trunk_light)

    # Layered conifer silhouette.
    rect(p, 14, 1, 19, 5, outline)
    rect(p, 11, 4, 22, 10, outline)
    rect(p, 8, 8, 25, 16, outline)
    rect(p, 5, 14, 28, 22, outline)
    rect(p, 2, 20, 31, 29, outline)
    rect(p, 0, 27, 32, 36, outline)
    rect(p, 13, 3, 20, 7, pine)
    rect(p, 10, 7, 23, 13, pine)
    rect(p, 7, 12, 26, 19, pine)
    rect(p, 4, 18, 29, 26, pine)
    rect(p, 2, 25, 30, 33, pine)
    rect(p, 14, 6, 19, 9, pine_mid)
    rect(p, 8, 14, 14, 17, pine_mid)
    rect(p, 19, 17, 25, 20, pine_mid)
    rect(p, 4, 24, 11, 27, pine_mid)
    rect(p, 22, 26, 29, 30, pine_mid)
    rect(p, 14, 1, 19, 3, snow)
    rect(p, 10, 5, 17, 7, snow)
    rect(p, 7, 10, 14, 12, snow)
    rect(p, 4, 16, 11, 18, snow)
    rect(p, 1, 23, 9, 25, snow)
    rect(p, 18, 8, 23, 10, snow_shadow)
    rect(p, 21, 19, 27, 21, snow_shadow)
    rect(p, 10, 30, 22, 34, snow_shadow)
    rect(p, 16, 37, 18, 43, signal)
    return p


def cactus() -> PixelGrid:
    p = grid(20, 40)
    outline = rgba("#354537")
    dark = rgba("#53704a")
    green = rgba("#78a95d")
    light = rgba("#b9c96e")
    signal = rgba("#d8e18a")

    rect(p, 7, 3, 14, 39, outline)
    rect(p, 9, 4, 13, 39, dark)
    rect(p, 10, 5, 12, 37, green)
    rect(p, 4, 14, 10, 19, outline)
    rect(p, 2, 12, 6, 17, outline)
    rect(p, 3, 13, 8, 17, dark)
    rect(p, 4, 13, 6, 16, green)
    rect(p, 13, 22, 17, 27, outline)
    rect(p, 16, 18, 19, 25, outline)
    rect(p, 14, 22, 17, 26, dark)
    rect(p, 16, 19, 18, 24, green)
    rect(p, 11, 7, 12, 13, light)
    pixel(p, 11, 16, signal)
    pixel(p, 11, 27, signal)
    rect(p, 8, 36, 14, 40, outline)
    return p


def grass_meadow() -> PixelGrid:
    p = grid(16, 12)
    dark = rgba("#2d5545")
    green = rgba("#66a75b")
    light = rgba("#a1cc6a")
    signal = rgba("#75d3a4")
    rect(p, 1, 10, 15, 12, dark)
    rect(p, 3, 5, 5, 11, dark)
    rect(p, 6, 2, 8, 11, dark)
    rect(p, 10, 6, 12, 11, dark)
    rect(p, 13, 3, 15, 11, dark)
    rect(p, 3, 6, 4, 10, green)
    rect(p, 6, 3, 7, 10, green)
    rect(p, 10, 7, 11, 10, light)
    rect(p, 13, 4, 14, 10, green)
    pixel(p, 8, 5, signal)
    return p


def grass_sunscorch() -> PixelGrid:
    p = grid(16, 12)
    dark = rgba("#6b4934")
    warm = rgba("#bf8b4b")
    light = rgba("#e7c36d")
    signal = rgba("#f4d98d")
    rect(p, 1, 10, 15, 12, dark)
    rect(p, 3, 5, 5, 11, dark)
    rect(p, 7, 1, 9, 11, dark)
    rect(p, 11, 6, 13, 11, dark)
    rect(p, 3, 6, 4, 10, warm)
    rect(p, 7, 2, 8, 10, light)
    rect(p, 11, 7, 12, 10, warm)
    pixel(p, 8, 5, signal)
    return p


def grass_frost() -> PixelGrid:
    p = grid(16, 12)
    dark = rgba("#426a78")
    blue = rgba("#79b8c0")
    snow = rgba("#dff8ec")
    signal = rgba("#9be5d6")
    rect(p, 1, 10, 15, 12, dark)
    rect(p, 3, 5, 5, 11, dark)
    rect(p, 7, 2, 9, 11, dark)
    rect(p, 11, 6, 13, 11, dark)
    rect(p, 3, 6, 4, 10, blue)
    rect(p, 7, 3, 8, 10, snow)
    rect(p, 11, 7, 12, 10, blue)
    pixel(p, 8, 5, signal)
    return p


def crystal_cluster() -> PixelGrid:
    p = grid(24, 24)
    outline = rgba("#25364c")
    base = rgba("#3b5d70")
    teal = rgba("#47c9bd")
    mint = rgba("#9af6db")
    blue = rgba("#5f9bca")
    violet = rgba("#a9a3f0")

    rect(p, 3, 19, 21, 23, outline)
    rect(p, 5, 17, 19, 21, base)
    rect(p, 5, 8, 10, 20, outline)
    rect(p, 8, 2, 14, 20, outline)
    rect(p, 13, 10, 19, 20, outline)
    rect(p, 6, 9, 9, 19, teal)
    rect(p, 9, 4, 12, 19, mint)
    rect(p, 14, 11, 18, 19, blue)
    rect(p, 9, 4, 10, 10, rgba("#d1fff0"))
    rect(p, 15, 12, 16, 16, violet)
    pixel(p, 7, 11, rgba("#b3fff0"))
    rect(p, 4, 20, 20, 21, rgba("#6c9e9f"))
    return p


def main() -> None:
    sprites = {
        "player.png": player(),
        "tree-meadow.png": meadow_tree(),
        "tree-frost.png": frost_tree(),
        "cactus.png": cactus(),
        "grass-meadow.png": grass_meadow(),
        "grass-sunscorch.png": grass_sunscorch(),
        "grass-frost.png": grass_frost(),
        "crystal-cluster.png": crystal_cluster(),
    }
    for name, pixels in sprites.items():
        save_png(OUT / name, pixels)
        print(f"created {name} ({len(pixels[0])}x{len(pixels)})")


if __name__ == "__main__":
    main()
