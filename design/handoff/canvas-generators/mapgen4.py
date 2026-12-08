from mapgen import *

G.update(json.load(open('/home/claude/tfmap/geo4.json')))
C, R = G['C'], G['R']

# natural sky by local hour: night, dawn, sunrise, morning gold, midday sky, golden hour, sunset, dusk, night
SKY = [(0, '#141B3D'), (4.5, '#1F275C'), (5.6, '#4A3B7A'), (6.5, '#D8707F'), (7.4, '#F4A35E'), (9, '#F6CF7E'), (11, '#A9D6F0'),
       (13.5, '#8CC7EB'), (15.8, '#C6DCCB'), (17, '#F5C26B'), (18, '#EE8A5A'), (19, '#B55C93'), (20.4, '#5E4596'), (22, '#272A6C'), (24, '#141B3D')]
GOOD, GOOD_SOFT, GOOD_INK = '#2FA84F', '#BFE8C8', '#0F5A24'


def _hex(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def sky(h):
    h %= 24
    for (h0, c0), (h1, c1) in zip(SKY, SKY[1:]):
        if h0 <= h <= h1:
            t = (h - h0) / (h1 - h0)
            a, b = _hex(c0), _hex(c1)
            return '#%02X%02X%02X' % tuple(round(x + (y - x) * t) for x, y in zip(a, b))
    return SKY[0][1]


def local_at(lon, utc=15.0):
    return utc + lon / 15


def arc(l0, l1, r):
    a, b = pt(l0, r), pt(l1, r)
    return f'M{f(a[0])} {f(a[1])}A{r} {r} 0 0 0 {f(b[0])} {f(b[1])}'


TEAMS4 = [  # code, slice, offset, name, city, local text
    ('PST', (-127.5, -112.5), -8, 'Pacific', 'la', '7:00 AM'),
    ('EST', (-82.5, -67.5), -5, 'Eastern', 'ny', '10:00 AM'),
    ('IST', (75, 90), 5.5, 'India', 'kol', '8:30 PM'),
]


def map4(t, teams=TEAMS4, aria=''):
    s = [f'<svg viewBox="{-t.get("pad", 80)} {-t.get("pad", 80)} {800 + 2 * t.get("pad", 80)} {800 + 2 * t.get("pad", 80)}" role="img" aria-label="North-pole-centered map at 3:00 PM UTC on Monday 7 December 2026, down to the edge of Antarctica, northern lands enlarged. '
         f'The ring and slices are shaded like the sky at each place\'s local time, from night through dawn, day, golden hour and dusk. {aria}" style="width: 100%; max-width: {t.get("maxw", 860)}px; height: auto; display: block; margin: 0 auto">']
    s.append(f'<defs><filter id="lift{t["id"]}" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="10" stdDeviation="11" flood-color="{t.get("shadow", "#14223F")}" flood-opacity="{t.get("shadow_op", 0.28)}"/></filter>')
    for code, (l0, l1), *_ in teams:
        s.append(f'<clipPath id="c{t["id"]}{code}"><path d="{sector(l0, l1, 0, R)}"/></clipPath>')
    big = ''.join(G[k] for k in t.get('big', ('us4', 'in4')))
    s.append(f'<g id="L{t["id"]}"><path d="{G["land4"]}" fill="{t["land"]}" stroke="{t["coast"]}" stroke-width="{t.get("coast_w", 2.6)}" stroke-linejoin="round"/>'
             f'<path d="{big}" fill="none" stroke="{t.get("big_col", t["coast"])}" stroke-width="2.6" stroke-dasharray="1 6.5" stroke-linecap="round"/></g>')
    nop0 = t.get('night_op', (0.10, 0.08, 0.08, 0.10))
    s.append(f'<g id="N{t["id"]}">' + ''.join(f'<path d="{d}" fill="{t["night"]}" fill-opacity="{o}"/>' for d, o in zip(G['night4'], nop0)) + '</g>')
    s.append('</defs>')
    if t.get('halo'):
        s.append(f'<circle cx="{C}" cy="{C}" r="{R + t.get("rim_r", 28) + t.get("rim_w", 30) / 2 + 52}" fill="{t["halo"]}"/>')
    s.append(f'<circle cx="{C}" cy="{C}" r="{R}" fill="{t["ocean"]}"/>')

    def sky_wedges(l0, l1, op):
        out = []
        steps = 3
        for i in range(steps):
            a = l0 + (l1 - l0) * i / steps
            b = l0 + (l1 - l0) * (i + 1) / steps
            out.append(f'<path d="{sector(a - 0.05, b + 0.05, 0, R)}" fill="{sky(local_at((a + b) / 2))}" fill-opacity="{op}"/>')
        return ''.join(out)

    if t.get('tint'):
        for z in G['zones']:
            s.append(sky_wedges(z['l0'], z['l1'], t['tint']))

    def landlayer():
        return f'<use href="#L{t["id"]}"/>'
    s.append(landlayer())
    nightl = f'<use href="#N{t["id"]}"/>'
    s.append(nightl)
    if t.get('grat'):
        s.append(''.join(f'<circle cx="{C}" cy="{C}" r="{g["r"]}" fill="none" stroke="{t["grat"]}" stroke-width="1" stroke-dasharray="2 6"/>' for g in G['grat4']))
    s.append(gutters(t['gutter'], t.get('gutter_w', 3), r0=t.get('hub', 22)))
    s.append(f'<circle cx="{C}" cy="{C}" r="{t.get("hub", 22)}" fill="{t["gutter"]}"/>')
    # team slices
    for code, (l0, l1), off, name, city, local in teams:
        mid = (l0 + l1) / 2
        lift = t.get('lift', 0)
        dx, dy = lift * math.cos(ang(mid)), lift * math.sin(ang(mid))
        inner = (f'<path d="{sector(l0, l1, 0, R)}" fill="{t["ocean"]}"/>' + (sky_wedges(l0, l1, t.get('team_tint', t.get('tint', 0.3)) + 0.1))
                 + f'<g clip-path="url(#c{t["id"]}{code})">{landlayer()}{nightl}</g>'
                 + f'<path d="{sector(l0, l1, 0, R)}" fill="none" stroke="{t["team"]}" stroke-width="{t.get("team_w", 4)}" stroke-linejoin="round"/>')
        s.append(f'<g transform="translate({f(dx)} {f(dy)})"' + (f' filter="url(#lift{t["id"]})"' if lift else '') + f'>{inner}</g>')
    # smooth sky ring: 2.5-degree pieces
    rr, rw = R + t.get('rim_r', 28), t.get('rim_w', 30)
    if t.get('rim', True):
        pieces = []
        for i in range(144):
            a = -180 + i * 2.5
            pieces.append(f'<path d="{arc(a - 0.15, a + 2.65, rr)}" stroke="{sky(local_at(a + 1.25))}"/>')
        s.append(f'<g fill="none" stroke-width="{rw}">{"".join(pieces)}</g>')
        # hour notches + labels outside
        for z in G['zones']:
            a, b = pt(z['l0'], rr - rw / 2), pt(z['l0'], rr + rw / 2)
            s.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="{t["notch"]}" stroke-width="2"/>')
            if not t.get('rim_labels', True):
                continue
            x, y = pt(15 * z['k'], rr + rw / 2 + 20)
            hz = z['local']
            if hz in t.get('skip_hours', ()):
                continue
            big = hz in (0, 12)
            lab = {0: 'midnight', 12: 'noon'}.get(hz, local_label(hz))
            s.append(f'<text x="{f(x)}" y="{f(y + 5)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{14 if big else 13}" font-weight="{900 if big else 700}" fill="{t["label_strong"] if big else t["label"]}">{lab}</text>')
        for code, (l0, l1), *_ in teams:
            s.append(f'<path d="{arc(l0 + 0.5, l1 - 0.5, rr)}" fill="none" stroke="{t["team"]}" stroke-width="{rw + 8}" stroke-opacity="0.95"/>'
                     f'<path d="{arc(l0 + 1.2, l1 - 1.2, rr)}" fill="none" stroke="{sky(local_at((l0 + l1) / 2))}" stroke-width="{rw - 6}"/>')
    # sun + moon on the ring
    if t.get('sunmoon', True):
        sx, sy = pt(G['sub'][0], rr)
        mx, my = pt(G['anti'][0], rr)
        rays = ''.join(f'M{f(sx + 17 * math.cos(math.radians(a)))} {f(sy + 17 * math.sin(math.radians(a)))}L{f(sx + 23 * math.cos(math.radians(a)))} {f(sy + 23 * math.sin(math.radians(a)))}' for a in range(0, 360, 45))
        s.append(f'<g aria-hidden="true"><path d="{rays}" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/><circle cx="{f(sx)}" cy="{f(sy)}" r="12" fill="#FFD27A" stroke="#FFFFFF" stroke-width="3"/>'
                 f'<circle cx="{f(mx)}" cy="{f(my)}" r="12" fill="#E8E6FF" stroke="#FFFFFF" stroke-width="3"/><circle cx="{f(mx + 5)}" cy="{f(my - 4)}" r="9" fill="{sky(0)}"/></g>')
    # badges
    for code, (l0, l1), off, name, city, local in teams:
        mid = (l0 + l1) / 2
        lift = t.get('lift', 0)
        bx, by = pt(mid, R * t.get('badge_r', 0.7))
        bx += lift * math.cos(ang(mid)); by += lift * math.sin(ang(mid))
        lab = f'{code} {local.replace(":00", "").replace(" AM", "a").replace(" PM", "p")}'
        if t.get('badge_code_only'):
            lab = code
        bf = t.get('badge_fs', 15)
        w = 18 * bf / 15 + len(lab) * 8.4 * bf / 15
        hh = 32 * bf / 15
        s.append(f'<g><rect x="{f(bx - w / 2)}" y="{f(by - hh / 2)}" width="{f(w)}" height="{f(hh)}" rx="{f(hh / 2)}" fill="{t["badge_bg"]}" stroke="{t["badge_ring"]}" stroke-width="2.5"/>'
                 f'<text x="{f(bx)}" y="{f(by + bf * 0.36)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{bf}" font-weight="900" fill="{t["badge_ink"]}">{lab}</text></g>')
    for extra in t.get('extras', []):
        s.append(extra)
    s.append('</svg>')
    return ''.join(s)


def daybar4(t, rows=(('EST', 'Eastern', -5, '10:00 AM'), ('PST', 'Pacific', -8, '7:00 AM'), ('IST', 'India', 5.5, '8:30 PM')),
            width=1300, rowh=44, gap=12, labelw=170, endw=120, everyone=True, sel=(10, 10.25), ok=(10, 10.5), fs=1.0, step=3, sub=True):
    span = width - labelw - endw
    X = lambda h: labelw + h / 24 * span
    top = 58
    nrows = len(rows) + (1 if everyone else 0)
    height = top + nrows * (rowh + gap) + 6
    ink, lab = t['ink'], t['label']
    o = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="Day bar for Monday 7 December, midnight to midnight Eastern time, in half-hour blocks shaded like the sky at each team\'s local time. The last row turns green where every team is inside acceptable hours: 10:00 to 10:30 AM Eastern. Meeting handle at 10:00." style="width: 100%; height: auto; display: block">']
    o.append('<defs>')
    for code, name, off, local in rows:
        stops = ''.join(f'<stop offset="{h / 24:.4f}" stop-color="{sky(h + 5 + off)}"/>' for h in [x / 4 for x in range(0, 97)])
        o.append(f'<linearGradient id="g{t["id"]}{code}" gradientUnits="userSpaceOnUse" x1="{X(0)}" y1="0" x2="{X(24)}" y2="0">{stops}</linearGradient>')
    o.append('</defs>')
    for h in range(0, 25, step):
        lb = {0: 'midnight', 12: 'noon', 24: 'midnight'}.get(h, local_label(h))
        o.append(f'<text x="{f(X(h))}" y="22" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{16 * fs if h % 12 == 0 else 14 * fs}" font-weight="{900 if h % 12 == 0 else 700}" fill="{ink if h % 12 == 0 else lab}">{lb}</text>')
    for h in range(25):
        o.append(f'<line x1="{f(X(h))}" y1="32" x2="{f(X(h))}" y2="{42 if h % 3 == 0 else 37}" stroke="{lab}" stroke-width="{2 if h % 3 == 0 else 1}" stroke-linecap="round"/>')
    cw = span / 48
    for i, (code, name, off, local) in enumerate(rows):
        y = top + i * (rowh + gap)
        o.append(f'<text x="14" y="{y + rowh * (0.46 if sub else 0.62)}" font-family="Nunito, sans-serif" font-size="{19 * fs}" font-weight="900" fill="{ink}">{code}</text>' + 
                 (f'<text x="14" y="{y + rowh * 0.46 + 18 * fs}" font-family="Nunito, sans-serif" font-size="{12.5 * fs}" font-weight="700" fill="{lab}">{name} · UTC{"+" if off > 0 else "−"}{int(abs(off))}{":30" if abs(off) % 1 else ""}</text>' if sub else ''))
        for c in range(48):
            o.append(f'<rect x="{f(X(c / 2) + 1.6)}" y="{y}" width="{f(cw - 3.2)}" height="{rowh}" rx="{min(10, rowh / 3)}" fill="url(#g{t["id"]}{code})"' + (f' stroke="{t["block_stroke"]}" stroke-width="1.5"' if t.get('block_stroke') else '') + '/>')
        for L in (0, 6, 12, 18):
            et = (L - 5 - off) % 24
            o.append(f'<text x="{f(X(et) + 5)}" y="{y + rowh - 9}" font-family="Nunito, sans-serif" font-size="{12 * fs}" font-weight="900" fill="#FFFFFF" stroke="#14223F" stroke-width="3" paint-order="stroke">{local_label(L)}</text>')
        if endw >= 60:
            o.append(f'<text x="{width - endw + 16}" y="{y + rowh / 2 + 7}" font-family="Nunito, sans-serif" font-size="{19 * fs}" font-weight="900" fill="{ink}">{local}</text>')
    if everyone:
        y = top + len(rows) * (rowh + gap)
        o.append(f'<text x="14" y="{y + rowh / 2 + 6}" font-family="Nunito, sans-serif" font-size="{16 * fs}" font-weight="900" fill="{GOOD if t.get("dark") else GOOD_INK}">Everyone</text>')
        for c in range(48):
            h = c / 2
            accept = all(7 <= ((h + 5 + off) % 24) < 21 for _, _, off, _ in rows)
            pref = all(9 <= ((h + 5 + off) % 24) < 17 for _, _, off, _ in rows)
            col = GOOD if pref else (GOOD if accept else t['empty'])
            op = 1 if accept else 1
            o.append(f'<rect x="{f(X(h) + 1.6)}" y="{y + 6}" width="{f(cw - 3.2)}" height="{rowh - 12}" rx="{min(10, rowh / 3)}" fill="{col}" fill-opacity="{op}"/>')
        if endw >= 60:
            o.append(f'<text x="{width - endw + 16}" y="{y + rowh / 2 + 6}" font-family="Nunito, sans-serif" font-size="{14 * fs}" font-weight="900" fill="{GOOD if t.get("dark") else GOOD_INK}">2 windows</text>')
    o.append(f'<rect x="{f(X(ok[0]) - 4)}" y="{top - 8}" width="{f(X(ok[1]) - X(ok[0]) + 8)}" height="{height - top + 4}" rx="12" fill="none" stroke="{GOOD}" stroke-width="3" stroke-dasharray="6 5"/>')
    o.append(f'<rect x="{f(X(sel[0]) - 2)}" y="{top - 12}" width="{f(X(sel[1]) - X(sel[0]) + 4)}" height="{height - top + 8}" rx="6" fill="#FFFFFF" fill-opacity="0.35" stroke="{t["handle"]}" stroke-width="3"/>')
    hx = (X(sel[0]) + X(sel[1])) / 2
    o.append(f'<circle cx="{f(hx)}" cy="{top - 22}" r="16" fill="{t["handle"]}"/><path d="M{f(hx - 5)} {top - 27}v10M{f(hx + 5)} {top - 27}v10" stroke="{t["handle_ink"]}" stroke-width="2.5" stroke-linecap="round"/>')
    o.append('</svg>')
    return ''.join(o)


def sky_legend(t, w=260):
    stops = ', '.join(f'{c} {h / 24 * 100:.1f}%' for h, c in SKY)
    labels = ''.join(f'<span>{x}</span>' for x in ['midnight', 'dawn', 'noon', 'dusk', 'midnight'])
    return (f'<div style="display: flex; flex-direction: column; gap: 4px; width: {w}px; max-width: 100%"><div style="height: 14px; border-radius: 999px; background: linear-gradient(90deg, {stops})"></div>'
            f'<div style="display: flex; justify-content: space-between; font-size: 12px; font-weight: 800; color: {t["label"]}">{labels}</div></div>')
