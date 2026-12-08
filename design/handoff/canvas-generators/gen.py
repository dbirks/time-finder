import math, json, os, sys

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

# Spec example: Mon 7 Dec 2026, reference zone America/New_York (ET).
# Profiles: 09-17 preferred, 07-21 stretch, rest otherwise. Hours in ET; >24 wraps.
TEAMS = [
    ("PT", "Pacific", [("rest", 0, 10), ("stretch", 10, 12), ("pref", 12, 20), ("stretch", 20, 24)], -3),
    ("ET", "Eastern", [("rest", 21, 31), ("stretch", 7, 9), ("pref", 9, 17), ("stretch", 17, 21)], 0),
    ("IST", "India", [("pref", 22.5, 30.5), ("stretch", 6.5, 10.5), ("rest", 10.5, 20.5), ("stretch", 20.5, 22.5)], 10.5),
]
MEET = (10.0, 10.25)
OK = (10.0, 10.5)


def pt(cx, cy, r, h):
    a = h / 24 * 2 * math.pi - math.pi / 2
    return cx + r * math.cos(a), cy + r * math.sin(a)


def arc(cx, cy, r, h0, h1):
    x0, y0 = pt(cx, cy, r, h0)
    x1, y1 = pt(cx, cy, r, h1)
    large = 1 if (h1 - h0) > 12 else 0
    return f"M{x0:.1f} {y0:.1f}A{r} {r} 0 {large} 1 {x1:.1f} {y1:.1f}"


def sector(cx, cy, r0, r1, h0, h1):
    a0 = pt(cx, cy, r1, h0); a1 = pt(cx, cy, r1, h1)
    b1 = pt(cx, cy, r0, h1); b0 = pt(cx, cy, r0, h0)
    return (f"M{a0[0]:.1f} {a0[1]:.1f}A{r1} {r1} 0 0 1 {a1[0]:.1f} {a1[1]:.1f}"
            f"L{b1[0]:.1f} {b1[1]:.1f}A{r0} {r0} 0 0 0 {b0[0]:.1f} {b0[1]:.1f}Z")


def rings(s, size=560):
    c = size / 2
    radii = s.get("radii", [212, 172, 132])
    w = s.get("w", 28)
    gap = s.get("gap", 0)
    cap = s.get("cap", "butt")
    o = [f'<svg viewBox="0 0 {size} {size}" role="img" aria-label="24-hour rings in Eastern Time. Outer ring Pacific, middle Eastern, inner India. Selected meeting 10:00 to 10:15 AM ET." style="width: 100%; max-width: {s.get("max", 520)}px; height: auto; display: block; margin: 0 auto">']
    o.append(f'<g font-family="{s["mono"]}" font-size="12" fill="{s["label"]}" text-anchor="middle" dominant-baseline="middle">')
    for h in range(24):
        r_a, r_b = radii[0] + w / 2 + 6, radii[0] + w / 2 + (14 if h % 3 == 0 else 10)
        x0, y0 = pt(c, c, r_a, h); x1, y1 = pt(c, c, r_b, h)
        o.append(f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="{s["tick"]}" stroke-width="{1.5 if h % 3 == 0 else 1}"/>')
        if h % 3 == 0:
            lx, ly = pt(c, c, radii[0] + w / 2 + 28, h)
            lab = {0: "12a", 12: "12p"}.get(h, f"{h % 12}{'a' if h < 12 else 'p'}")
            o.append(f'<text x="{lx:.1f}" y="{ly:.1f}">{lab}</text>')
    o.append('</g>')
    for (abbr, name, segs, _), r in zip(TEAMS, radii):
        if s.get("track"):
            o.append(f'<circle cx="{c}" cy="{c}" r="{r}" fill="none" stroke="{s["track"]}" stroke-width="{w + 6}"/>')
        for kind, h0, h1 in segs:
            g = gap / 2
            o.append(f'<path d="{arc(c, c, r, h0 + g, h1 - g)}" fill="none" stroke="{s[kind]}" stroke-width="{w}" stroke-linecap="{cap}"/>')
    # acceptable-for-all band and selected wedge
    o.append(f'<path d="{sector(c, c, radii[-1] - w / 2 - 6, radii[0] + w / 2 + 4, *OK)}" fill="{s["band"]}" stroke="{s["sel"]}" stroke-width="1.5" stroke-dasharray="4 3"/>')
    o.append(f'<path d="{sector(c, c, radii[-1] - w / 2 - 10, radii[0] + w / 2 + 10, *MEET)}" fill="{s["sel"]}" fill-opacity="0.9" stroke="{s["sel"]}" stroke-width="2" stroke-linejoin="round"/>')
    # ring labels at the bottom (6 PM side is free of the wedge)
    for (abbr, *_), r in zip(TEAMS, radii):
        x, y = pt(c, c, r, 12)
        o.append(f'<text x="{x:.1f}" y="{y + 1:.1f}" text-anchor="middle" dominant-baseline="middle" font-family="{s["sans"]}" font-size="12" font-weight="700" fill="{s["ringtext"]}" stroke="{s["halo"]}" stroke-width="4" paint-order="stroke">{abbr}</text>')
    o.append(f'<g text-anchor="middle" font-family="{s["sans"]}" fill="{s["ink"]}"><text x="{c}" y="{c - 18}" font-size="13" fill="{s["label"]}">Reference · ET</text>'
             f'<text x="{c}" y="{c + 16}" font-size="{s.get("big", 38)}" font-weight="{s.get("bigw", 700)}" font-family="{s.get("bigfont", s["sans"])}">10:00</text>'
             f'<text x="{c}" y="{c + 44}" font-size="13" fill="{s["label"]}">AM · Mon 7 Dec · 15 min</text></g>')
    o.append('</svg>')
    return "".join(o)


def timeline(s, width=900, rowh=30, compact=False):
    left, right = 92, 16
    span = width - left - right
    X = lambda h: left + h / 24 * span
    top = 34
    pitch = rowh + (30 if not compact else 22)
    height = top + pitch * len(TEAMS) + 6
    o = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="Timeline in Eastern Time with each team\'s local hours. Selected meeting 10:00 to 10:15 AM ET; all three teams are within acceptable hours from 10:00 to 10:30 AM ET." style="width: 100%; height: auto; display: block">']
    o.append(f'<defs><pattern id="hatch{s["id"]}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="{s["blocked"]}"/><line x1="0" y1="0" x2="0" y2="6" stroke="#fff" stroke-width="2"/></pattern></defs>')
    o.append(f'<g font-family="{s["mono"]}" font-size="11" fill="{s["label"]}" text-anchor="middle">')
    for h in range(0, 25, 3):
        lab = {0: "12a", 12: "12p", 24: "12a"}.get(h, f"{h % 12}{'a' if h < 12 else 'p'}")
        o.append(f'<text x="{X(h):.1f}" y="14">{lab}</text><line x1="{X(h):.1f}" y1="20" x2="{X(h):.1f}" y2="{height - 4}" stroke="{s["grid"]}" stroke-width="1"/>')
    o.append(f'<text x="{left - 10}" y="14" text-anchor="end" font-weight="700">ET</text></g>')
    for i, (abbr, name, segs, off) in enumerate(TEAMS):
        y = top + i * pitch + (16 if not compact else 12)
        for kind, h0, h1 in segs:
            parts = [(h0, min(h1, 24))] + ([(0, h1 - 24)] if h1 > 24 else [])
            for a, b in parts:
                if b > a:
                    o.append(f'<rect x="{X(a):.1f}" y="{y}" width="{X(b) - X(a):.1f}" height="{rowh}" fill="{s[kind]}" rx="{s.get("rx", 0)}"/>')
        o.append(f'<text x="{left - 10}" y="{y + rowh / 2 + 4}" text-anchor="end" font-family="{s["sans"]}" font-size="13" font-weight="700" fill="{s["ink"]}">{name}</text>')
        # local clock ticks above the row
        for L in range(0, 24, 3):
            et = (L - off) % 24
            if 0.3 < et < 23.7:
                lab = {0: "12a", 12: "12p"}.get(L, f"{L % 12}{'a' if L < 12 else 'p'}")
                o.append(f'<text x="{X(et):.1f}" y="{y - 4}" text-anchor="middle" font-family="{s["mono"]}" font-size="10" fill="{s["label"]}">{lab}</text>')
    y0, y1 = top + 8, height - 2
    o.append(f'<rect x="{X(OK[0]):.1f}" y="{y0}" width="{X(OK[1]) - X(OK[0]):.1f}" height="{y1 - y0}" fill="{s["band"]}" stroke="{s["sel"]}" stroke-dasharray="4 3"/>')
    o.append(f'<rect x="{X(MEET[0]) - 1:.1f}" y="{y0 - 4}" width="{X(MEET[1]) - X(MEET[0]) + 2:.1f}" height="{y1 - y0 + 4}" fill="none" stroke="{s["sel"]}" stroke-width="2.5"/>')
    o.append('</svg>')
    return "".join(o), height


ICONS = {
    "Rings": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12V3M12 12l6.4-6.4"/>',
    "Polar": '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
    "Globe": '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
    "Map": '<rect x="2" y="5" width="20" height="14" rx="7"/><path d="M2.5 12h19M12 5v14"/>',
    "Timeline": '<path d="M3 7h9M7 12h13M3 17h8M15 3.5v17"/>',
}


def icon(name, size=18):
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>'


def page(title, fonts, body, w, h):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?{fonts}&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
a{{color:inherit}}a:hover{{opacity:.85}}
button{{font:inherit;color:inherit;cursor:pointer}}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
'''


def write(name, html):
    with open(os.path.join(OUT, name), "w") as f:
        f.write(html)
    print(name, len(html))
