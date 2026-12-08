"""Rebuild prototype/index.html from src.html by inlining the polar land path.

Usage: python3 build_prototype.py
Reads ../map/land-polar.json (key "land") and replaces __LAND__ in src.html.
"""
import json, pathlib
here = pathlib.Path(__file__).parent
land = json.loads((here.parent / 'map' / 'land-polar.json').read_text())['land']
src = (here / 'src.html').read_text()
(here / 'index.html').write_text(src.replace('__LAND__', land))
print('wrote', here / 'index.html')
