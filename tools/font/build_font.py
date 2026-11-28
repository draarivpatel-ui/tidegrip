#!/usr/bin/env python3
"""Build Tidegrip Display from the polygon outlines in glyphs.json."""
import json
import sys
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

ROOT = Path(__file__).resolve().parents[2]
GLYPHS = Path(__file__).with_name("glyphs.json")
OUT = ROOT / "assets" / "fonts" / "Tidegrip-Display.woff2"


def tt_glyph(contours):
    pen = TTGlyphPen(None)
    for contour in contours:
        if not contour:
            continue
        pen.moveTo(tuple(contour[0]))
        for point in contour[1:]:
            pen.lineTo(tuple(point))
        pen.closePath()
    return pen.glyph()


def main():
    data = json.loads(GLYPHS.read_text())
    order = [".notdef", "space"] + sorted(data["glyphs"].keys(), key=lambda n: data["glyphs"][n]["codepoint"])
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    cmap = {32: "space"}
    glyf = {".notdef": tt_glyph([]), "space": tt_glyph([])}
    metrics = {".notdef": (500, 0), "space": (360, 0)}
    for name in order[2:]:
        item = data["glyphs"][name]
        cmap[item["codepoint"]] = name
        glyf[name] = tt_glyph(item["contours"])
        metrics[name] = (item.get("advance", 700), item.get("lsb", 0))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=850, descent=-150)
    fb.setupOS2(
        sTypoAscender=850,
        sTypoDescender=-150,
        usWinAscent=850,
        usWinDescent=150,
        xHeight=520,
        sCapHeight=700,
        achVendID="TGRP",
        fsSelection=1 << 6,
        usWeightClass=700,
    )
    fb.setupNameTable({
        "familyName": "Tidegrip Display",
        "styleName": "Regular",
        "uniqueFontIdentifier": "Tidegrip Display Regular 0.1",
        "fullName": "Tidegrip Display Regular",
        "psName": "TidegripDisplay-Regular",
        "version": "Version 0.1",
    })
    fb.setupPost(italicAngle=0, underlinePosition=-80, underlineThickness=50)
    fb.setupMaxp()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    fb.font.flavor = "woff2"
    fb.save(OUT)
    print(f"built {OUT} ({OUT.stat().st_size} bytes, {len(order)} glyphs)")


if __name__ == "__main__":
    sys.exit(main())
