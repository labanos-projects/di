#!/usr/bin/env python3
"""Draws every icon and splash picture of both apps from golfer.svg (traced from the DI logo).
Only needed when the drawing changes:  pip install cairosvg pillow && python3 app/icons/make.py"""
import io, pathlib, re
import cairosvg
from PIL import Image, ImageDraw

here = pathlib.Path(__file__).resolve().parent
app = here.parent
svg = (here / 'golfer.svg').read_text()
vw, vh = map(float, re.search(r'viewBox="\S+ \S+ (\S+) (\S+)"', svg).groups())

def draw(w, h, frac):
    """The golfer centred on white, `frac` of the shorter side high."""
    gh = round(min(w, h) * frac); gw = round(gh * vw / vh)
    g = Image.open(io.BytesIO(cairosvg.svg2png(svg.encode(), output_width=gw, output_height=gh))).convert('RGBA')
    im = Image.new('RGB', (w, h), 'white'); im.paste(g, ((w - gw) // 2, (h - gh) // 2), g)
    return im

def masked(size, frac, radius):
    im = draw(size, size, frac).convert('RGBA'); m = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius * 4, fill=255)
    im.putalpha(m.resize((size, size), Image.LANCZOS)); return im

assets = app / 'ios/App/App/Assets.xcassets'
draw(1024, 1024, .82).save(assets / 'AppIcon.appiconset/AppIcon-512@2x.png')
for f in (assets / 'Splash.imageset').glob('*.png'): draw(2732, 2732, .16).save(f)
res = app / 'android/app/src/main/res'
for d in res.glob('mipmap-*dpi'):
    n = Image.open(d / 'ic_launcher.png').width
    masked(n, .78, n * .18).save(d / 'ic_launcher.png')
    masked(n, .66, n / 2).save(d / 'ic_launcher_round.png')
    f = d / 'ic_launcher_foreground.png'; n = Image.open(f).width
    draw(n, n, .50).save(f)                      # adaptive icon: only the middle 61% is always visible
for f in res.glob('drawable*/splash.png'):
    w, h = Image.open(f).size; draw(w, h, .32).save(f)
draw(512, 512, .82).save(here / 'play-store-512.png')
