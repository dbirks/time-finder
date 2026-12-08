from mapgen import *

G.update(json.load(open('/home/claude/tfmap/geo3.json')))

# local-hour phases: morning (orange), work (teal), evening (purple), night
def phase(h):
    h = h % 24
    if 7 <= h < 9:
        return 'morning'
    if 9 <= h < 17:
        return 'work'
    if 17 <= h < 21:
        return 'evening'
    return 'night'

LIGHT_PH = {'morning': '#F59F4C', 'work': '#2EAD9B', 'evening': '#8E72DB', 'night': '#3E4E85'}
DARK_PH = {'morning': '#F7A85E', 'work': '#3CC7B2', 'evening': '#A98DF2', 'night': '#33467E'}
ZONES3 = [('PST', 'pt', -8, 'Pacific', '7:00 AM'), ('EST', 'et', -5, 'Eastern', '10:00 AM'), ('IST', 'ist', 5.5, 'India', '8:30 PM')]


def arc(l0, l1, r):
    a, b = pt(l0, r), pt(l1, r)
    return f'M{f(a[0])} {f(a[1])}A{r} {r} 0 0 0 {f(b[0])} {f(b[1])}'


def chunky_map(t, aria_extra=''):
    """t: theme dict. Returns an SVG string for the chunky polar map."""
    PH = t['ph']
    s = [svg_open(POLAR_ARIA + ' ' + aria_extra, maxw=t.get('maxw', 740), pad=t.get('pad', 70))]
    s.append(f'<defs><filter id="lift{t["id"]}" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="{t.get("shadow", "#1D3557")}" flood-opacity="{t.get("shadow_op", 0.25)}"/></filter>')
    for key in ('pt', 'et', 'ist'):
        sl = G['slices'][key]
        s.append(f'<clipPath id="clip{t["id"]}{key}"><path d="{sector(sl["l0"], sl["l1"], 0, R)}"/></clipPath>')
    s.append('</defs>')
    if t.get('plate'):
        s.append(f'<circle cx="{C}" cy="{C}" r="{R + 64}" fill="{t["plate"]}"/>')
    s.append(f'<circle cx="{C}" cy="{C}" r="{R}" fill="{t["ocean"]}"/>')
    if t.get('slice_tint'):
        for z in G['zones']:
            s.append(f'<path d="{sector(z["l0"], z["l1"], 0, R)}" fill="{PH[phase(z["local"])]}" fill-opacity="{t["slice_tint"]}"/>')

    def landlayer():
        return (f'<path d="{G[t.get("land", "landHeavy")]}" fill="{t["land_fill"]}" stroke="{t["land_stroke"]}" stroke-width="{t.get("land_w", 3.2)}" stroke-linejoin="round"/>'
                f'<path d="{G["usHeavy"]}{G["inHeavy"]}" fill="{t["big_fill"]}" stroke="{t.get("big_stroke", t["land_stroke"])}" stroke-width="{t.get("big_w", 2.2)}" stroke-linejoin="round" stroke-dasharray="{t.get("big_dash", "none")}" stroke-linecap="round"/>')
    s.append(landlayer())
    s.append(''.join(f'<path d="{d}" fill="{t["night"]}" fill-opacity="{o}"/>' for d, o in zip(G['night'], t.get('night_op', (0.12, 0.10, 0.10, 0.14)))))
    s.append(gutters(t['gutter'], t.get('gutter_w', 7), r0=t.get('hub', 40)))
    s.append(f'<circle cx="{C}" cy="{C}" r="{t.get("hub", 40)}" fill="{t["gutter"]}"/>')
    if t.get('terminator', True):
        s.append(terminator(t['rise'], t['set'], w=3.5, dash='2 9', labels=False))
    # team slices
    for code, key, off, name, local in ZONES3:
        sl = G['slices'][key]
        mid = (sl['l0'] + sl['l1']) / 2
        lift = t.get('lift', 0)
        dx, dy = lift * math.cos(ang(mid)), lift * math.sin(ang(mid))
        inner = (f'<path d="{sector(sl["l0"], sl["l1"], 0, R)}" fill="{t["ocean"]}"/>'
                 + (f'<path d="{sector(sl["l0"], sl["l1"], 0, R)}" fill="{PH[phase(15 + off)]}" fill-opacity="{t["slice_tint"]}"/>' if t.get('slice_tint') else '')
                 + f'<path d="{sector(sl["l0"], sl["l1"], 0, R)}" fill="{t["team_tint"]}" fill-opacity="{t.get("team_op", 0.22)}"/>'
                 + f'<g clip-path="url(#clip{t["id"]}{key})">{landlayer()}'
                 + ''.join(f'<path d="{d}" fill="{t["night"]}" fill-opacity="{o}"/>' for d, o in zip(G['night'], t.get('night_op', (0.12, 0.10, 0.10, 0.14))))
                 + '</g>'
                 + f'<path d="{sector(sl["l0"], sl["l1"], 0, R)}" fill="none" stroke="{t["team_stroke"]}" stroke-width="{t.get("team_w", 4)}" stroke-linejoin="round"/>')
        s.append(f'<g transform="translate({f(dx)} {f(dy)})"' + (f' filter="url(#lift{t["id"]})"' if lift else '') + f'>{inner}</g>')
    # chunky rim of rounded phase pills
    if t.get('rim', True):
        rr = R + t.get('rim_gap', 26)
        for z in G['zones']:
            col = PH[phase(z['local'])]
            s.append(f'<path d="{arc(z["l0"] + 3.9, z["l1"] - 3.9, rr)}" fill="none" stroke="{col}" stroke-width="{t.get("rim_w", 26)}" stroke-linecap="round"/>')
        for code, key, off, name, local in ZONES3:
            sl = G['slices'][key]
            s.append(f'<path d="{arc(sl["l0"] + 3.9, sl["l1"] - 3.9, rr)}" fill="none" stroke="{t["team_stroke"]}" stroke-width="{t.get("rim_w", 26) + 10}" stroke-linecap="round" stroke-opacity="0.9"/>'
                     f'<path d="{arc(sl["l0"] + 3.9, sl["l1"] - 3.9, rr)}" fill="none" stroke="{PH[phase(15 + off)]}" stroke-width="{t.get("rim_w", 26)}" stroke-linecap="round"/>')
        if t.get('rim_labels', True):
            for z in G['zones']:
                x, y = pt(15 * z['k'], rr + t.get('rim_w', 26) / 2 + 18)
                s.append(f'<text x="{f(x)}" y="{f(y + 4.5)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="13" font-weight="800" fill="{t["label"]}">{local_label(z["local"])}</text>')
    # zone badges for the team slices
    for code, key, off, name, local in ZONES3:
        sl = G['slices'][key]
        mid = (sl['l0'] + sl['l1']) / 2
        lift = t.get('lift', 0)
        bx, by = pt(mid, R * t.get('badge_r', 0.66))
        bx += lift * math.cos(ang(mid)); by += lift * math.sin(ang(mid))
        lab = f'{code} {local.replace(":00", "").replace(" AM", "a").replace(" PM", "p").replace(":30", ":30")}'
        w = 16 + len(lab) * 8.2
        s.append(f'<g><rect x="{f(bx - w / 2)}" y="{f(by - 15)}" width="{f(w)}" height="30" rx="15" fill="{t["badge_bg"]}" stroke="{t["badge_ring"]}" stroke-width="2.5"/>'
                 f'<text x="{f(bx)}" y="{f(by + 5)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="14" font-weight="900" fill="{t["badge_ink"]}">{lab}</text></g>')
    if t.get('sun', True):
        s.append(sun_marker(t.get('sun_col', '#E39A23'), halo=t.get('sun_halo', '#FFFFFF')))
    if t.get('knob'):
        kx, ky = pt(-75, R + t.get('rim_gap', 26))
        s.append(f'<g><circle cx="{f(kx)}" cy="{f(ky)}" r="24" fill="#FFFFFF" stroke="{t["team_stroke"]}" stroke-width="4"/><circle cx="{f(kx)}" cy="{f(ky)}" r="9" fill="{t["team_stroke"]}"/></g>')
    s.append('</svg>')
    return ''.join(s)


def scrubber(t, labelw=110, width=1000):
    PH = t['ph']
    span = width - labelw - 16
    X = lambda h: labelw + h / 24 * span
    rows = [('EST', -5), ('PST', -8), ('IST', 5.5)]
    top, barh = 44, 52
    rowh, rowgap = 20, 8
    rows_y = top + barh + 18
    height = rows_y + len(rows) * (rowh + rowgap) + 10
    o = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="Day bar, midnight to midnight Eastern time, one segment per hour, colored night, morning, work and evening. Rows below show each team. Meeting handle at 10:00 to 10:15 AM; 10:00 to 10:30 works for everyone." style="width: 100%; height: auto; display: block">']
    for h in range(0, 25, 3):
        lab = {0: 'midnight', 12: 'noon', 24: 'midnight'}.get(h, local_label(h))
        o.append(f'<text x="{f(X(h))}" y="24" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{14 if h % 12 == 0 else 13}" font-weight="{900 if h % 12 == 0 else 700}" fill="{t["label"]}">{lab}</text>')
    o.append(f'<text x="{labelw - 14}" y="{top + barh / 2 + 6}" text-anchor="end" font-family="Nunito, sans-serif" font-size="16" font-weight="900" fill="{t["ink"]}">ET</text>')
    cw = span / 24
    for h in range(24):
        o.append(f'<rect x="{f(X(h) + 2.5)}" y="{top}" width="{f(cw - 5)}" height="{barh}" rx="12" fill="{PH[phase(h)]}"/>')
    for i, (code, off) in enumerate(rows):
        y = rows_y + i * (rowh + rowgap)
        o.append(f'<text x="{labelw - 14}" y="{y + rowh - 5}" text-anchor="end" font-family="Nunito, sans-serif" font-size="13" font-weight="800" fill="{t["label"]}">{code}</text>')
        for c in range(48):
            h = c / 2
            o.append(f'<rect x="{f(X(h) + 1.5)}" y="{y}" width="{f(cw / 2 - 3)}" height="{rowh}" rx="6" fill="{PH[phase(h + 5 + off)]}"/>')
    # works-for-everyone bracket and the meeting handle
    o.append(f'<rect x="{f(X(10) - 3)}" y="{top - 8}" width="{f(X(10.5) - X(10) + 6)}" height="{height - top + 2}" rx="12" fill="none" stroke="{t["ink"]}" stroke-width="2.5" stroke-dasharray="5 5"/>')
    o.append(f'<rect x="{f(X(10) - 1)}" y="{top - 10}" width="{f(X(10.25) - X(10) + 2)}" height="{height - top + 4}" rx="5" fill="{t["handle"]}" stroke="{t["handle_ring"]}" stroke-width="2"/>')
    hx = (X(10) + X(10.25)) / 2
    o.append(f'<circle cx="{f(hx)}" cy="{top - 14}" r="14" fill="{t["handle"]}" stroke="{t["handle_ring"]}" stroke-width="3"/>'
             f'<path d="M{f(hx - 4)} {top - 18}v8M{f(hx + 4)} {top - 18}v8" stroke="{t["handle_ring"]}" stroke-width="2" stroke-linecap="round"/>')
    o.append('</svg>')
    return ''.join(o)


def legend3(t, swatch_radius=6):
    PH = t['ph']
    return ''.join(f'<span style="display: flex; align-items: center; gap: 7px"><span style="width: 22px; height: 14px; border-radius: {swatch_radius}px; background: {PH[k]}"></span>{lab}</span>'
                   for k, lab in [('morning', 'Morning 7–9'), ('work', 'Work 9–5'), ('evening', 'Evening 5–9'), ('night', 'Night')])
