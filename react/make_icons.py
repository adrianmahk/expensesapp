#!/usr/bin/env python3
"""Generate PWA icons (PNG) with the standard library only.

The repository stays text-only; GitHub Actions runs this before deploying
to GitHub Pages so icons/*.png exist on the published site.
"""
import math
import os
import struct
import zlib

TEAL = (20, 83, 45, 255)
TEAL_DARK = (16, 66, 36, 255)
WHITE = (255, 255, 255, 255)
CREAM = (250, 250, 248, 255)
GOLD = (245, 197, 66, 255)
TRANSPARENT = (0, 0, 0, 0)


def write_png(path, size, pixels):
    raw = b"".join(b"\x00" + bytes(pixels[y * size * 4:(y + 1) * size * 4])
                   for y in range(size))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(raw, 9))
           + chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)


def rounded_rect(x, y, x0, y0, x1, y1, r):
    if x < x0 or x > x1 or y < y0 or y > y1:
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def render(size, maskable=False):
    px = bytearray(size * size * 4)
    s = size / 512.0
    pad = 0 if maskable else 28 * s
    radius = 0 if maskable else 96 * s
    for j in range(size):
        for i in range(size):
            x, y = i + 0.5, j + 0.5
            color = TRANSPARENT
            if rounded_rect(x, y, pad, pad, size - pad, size - pad, radius):
                # subtle vertical gradient
                t = y / size
                color = tuple(int(TEAL[k] + (TEAL_DARK[k] - TEAL[k]) * t)
                              for k in range(3)) + (255,)
            # wallet body
            if rounded_rect(x, y, 116 * s, 176 * s, 396 * s, 356 * s, 36 * s):
                color = CREAM
            # wallet top flap line
            if rounded_rect(x, y, 116 * s, 176 * s, 396 * s, 222 * s, 36 * s) \
                    and y < 222 * s:
                color = WHITE
            # card slot
            if rounded_rect(x, y, 292 * s, 246 * s, 396 * s, 306 * s, 30 * s):
                color = TEAL
            # coin
            if math.hypot(x - 330 * s, y - 276 * s) <= 17 * s:
                color = GOLD
            o = (j * size + i) * 4
            px[o:o + 4] = bytes(color)
    return px


def main():
    root = os.path.dirname(os.path.abspath(__file__))
    icons = os.path.join(root, "public", "icons")
    os.makedirs(icons, exist_ok=True)
    jobs = [("icon-192.png", 192, False),
            ("icon-512.png", 512, False),
            ("icon-maskable-512.png", 512, True),
            ("apple-touch-icon.png", 180, True)]
    for name, size, maskable in jobs:
        write_png(os.path.join(icons, name), size, render(size, maskable))
        print("wrote", name)

    # iOS app icon + splash (repo is text-only; generated in CI too).
    assets = os.path.join(root, "ios", "App", "App", "Assets.xcassets")
    if os.path.isdir(assets):
        icon_dir = os.path.join(assets, "AppIcon.appiconset")
        os.makedirs(icon_dir, exist_ok=True)
        write_png(os.path.join(icon_dir, "AppIcon-512@2x.png"),
                  1024, render(1024, maskable=True))
        print("wrote AppIcon-512@2x.png")
        splash_dir = os.path.join(assets, "Splash.imageset")
        os.makedirs(splash_dir, exist_ok=True)
        size, icon_size = 2732, 640
        px = bytearray(bytes(CREAM) * (size * size))
        icon = render(icon_size)
        off = (size - icon_size) // 2
        for j in range(icon_size):
            for i in range(icon_size):
                src = (j * icon_size + i) * 4
                if icon[src + 3] == 0:
                    continue
                dst = ((j + off) * size + (i + off)) * 4
                px[dst:dst + 4] = icon[src:src + 4]
        for name in ("splash-2732x2732.png", "splash-2732x2732-1.png",
                     "splash-2732x2732-2.png"):
            write_png(os.path.join(splash_dir, name), size, px)
            print("wrote", name)


if __name__ == "__main__":
    main()
