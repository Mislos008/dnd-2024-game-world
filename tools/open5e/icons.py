#!/usr/bin/env python3
"""Copy the game-icons.net SVGs referenced in tools/open5e/icons.json into public/content-icons/,
recoloured to the app's gold. Icons: https://game-icons.net (CC BY 3.0, see seed/SOURCES.md).

    curl -LO https://game-icons.net/archives/svg/zip/000000/transparent/game-icons.net.svg.zip
    unzip game-icons.net.svg.zip -d game-icons
    python3 tools/open5e/icons.py game-icons/icons/000000/transparent/1x1
"""
import json, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]
if len(sys.argv) != 2: sys.exit(__doc__)
SRC = pathlib.Path(sys.argv[1])
OUT = ROOT / 'public' / 'content-icons'; OUT.mkdir(exist_ok=True)
GOLD = '#e0b84a'
names = sorted({v for grp in json.loads((ROOT / 'tools/open5e/icons.json').read_text()).values() for v in grp.values()})
for n in names:
    svg = (SRC / f'{n}.svg').read_text()
    svg = re.sub(r'<path d="M0 0h512v512H0z"/>', '', svg)            # drop background square if present
    svg = re.sub(r'fill="#(000|000000|fff|ffffff)"', f'fill="{GOLD}"', svg)
    if 'fill=' not in svg: svg = svg.replace('<path ', f'<path fill="{GOLD}" ')
    svg = svg.replace('viewBox="0 0 512 512"', 'viewBox="-80 -80 672 672"')   # built-in margin – looks right at any size
    (OUT / (n.replace('/', '--') + '.svg')).write_text(svg)
print(f'{len(names)} icons -> {OUT.relative_to(ROOT)}')
