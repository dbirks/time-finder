import json, math, os, sys
sys.path.insert(0, '/home/claude/tfgen')
from gen import page, icon, ICONS, write  # noqa

G = json.load(open('/home/claude/tfmap/geo.json'))
C, R = G['C'], G['R']


def f(v):
    return f'{v:.1f}'


def ang(lon):
    return math.radians(90 - lon)


def pt(lon, r):
    return C + r * math.cos(ang(lon)), C + r * math.sin(ang(lon))


def sector(l0, l1, r0, r1):
    a, b, c, d = pt(l0, r1), pt(l1, r1), pt(l1, r0), pt(l0, r0)
    large = 1 if (l1 - l0) > 180 else 0
    if r0 <= 0:
        return f'M{C} {C}L{f(a[0])} {f(a[1])}A{r1} {r1} 0 {large} 0 {f(b[0])} {f(b[1])}Z'
    return (f'M{f(a[0])} {f(a[1])}A{r1} {r1} 0 {large} 0 {f(b[0])} {f(b[1])}'
            f'L{f(c[0])} {f(c[1])}A{r0} {r0} 0 {large} 1 {f(d[0])} {f(d[1])}Z')


def local_label(h):
    h = int(h) % 24
    return {0: '12a', 12: '12p'}.get(h, f'{h % 12}{"a" if h < 12 else "p"}')


def state(h):
    h = h % 24
    if 9 <= h < 17:
        return 'pref'
    if 7 <= h < 9 or 17 <= h < 21:
        return 'stretch'
    return 'rest'


TEAMS = [  # key, name, city key, slice key, local, state, note
    ('pt', 'Pacific', 'la', 'pt', '7:00 AM', 'stretch', 'Just after sunrise'),
    ('et', 'Eastern', 'ny', 'et', '10:00 AM', 'pref', 'Morning daylight'),
    ('ist', 'India', 'kol', 'ist', '8:30 PM', 'stretch', 'After sunset'),
]

MOON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'
SLIDERS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>'
SEARCH = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'
SUNI = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
MOONI = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'
DOWN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 11l5 5 5-5M5 20h14"/></svg>'

POLAR_ARIA = ('North-pole-centered map at 3:00 PM UTC, Monday 7 December 2026. Pie slices mark nominal one-hour time zones. '
              'Teams: Los Angeles 7:00 AM just after sunrise, New York 10:00 AM in daylight, Kolkata 8:30 PM after dark. '
              'Night covers the Asian side of the map and the North Pole.')


def blob_logo(fill='#CFE3FA', stroke='#1D3557', accent='#3D7BD9'):
    return (f'<svg width="38" height="34" viewBox="0 0 44 40" aria-hidden="true"><ellipse cx="22" cy="22" rx="20" ry="16" fill="{fill}" stroke="{stroke}" stroke-width="2"/>'
            f'<ellipse cx="16" cy="15" rx="6" ry="3.5" fill="#FFFFFF"/><circle cx="22" cy="22" r="8" fill="none" stroke="{accent}" stroke-width="2"/>'
            f'<path d="M22 22V14" stroke="{stroke}" stroke-width="2.2" stroke-linecap="round"/><path d="M22 22l5 3" stroke="{stroke}" stroke-width="2.2" stroke-linecap="round"/></svg>')


def nav(active='Polar', on='background: #1D3557; color: #FFFFFF', off='background: transparent; color: #33496B', radius=999, extra=''):
    return ''.join(
        f'<button style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border: 0; border-radius: {radius}px; font-weight: 700; font-size: 14px; {on if n == active else off}{extra}"{" aria-pressed=\"true\"" if n == active else ""}>{icon(n)}{n}</button>'
        for n in ICONS)


def gutters(color, width, r0=34, r1=None, dash=''):
    r1 = r1 or R
    out = []
    for k in range(-12, 12):
        lon = 15 * k + 7.5
        a, b = pt(lon, r0), pt(lon, r1)
        out.append(f'M{f(a[0])} {f(a[1])}L{f(b[0])} {f(b[1])}')
    da = f' stroke-dasharray="{dash}"' if dash else ''
    return f'<path d="{"".join(out)}" stroke="{color}" stroke-width="{width}" stroke-linecap="round" fill="none"{da}/>'


def grat(color, width=1, dash='2 5'):
    return ''.join(f'<circle cx="{C}" cy="{C}" r="{f(g["r"])}" fill="none" stroke="{color}" stroke-width="{width}" stroke-dasharray="{dash}"/>' for g in G['grat'])


def land(fill, stroke, sw=1.2, bstroke=None, bw=0.6, bdash=''):
    bd = f' stroke-dasharray="{bdash}"' if bdash else ''
    return (f'<path d="{G["land"]}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"/>'
            f'<path d="{G["borders"]}" fill="none" stroke="{bstroke or stroke}" stroke-width="{bw}" stroke-linejoin="round"{bd}/>')


def night(fill, op=(0.12, 0.10, 0.10, 0.12)):
    return ''.join(f'<path d="{d}" fill="{fill}" fill-opacity="{o}"/>' for d, o in zip(G['night'], op))


def terminator(rise_col, set_col, w=2.5, dash='7 6', labels=True, font='Nunito, sans-serif', halo='#FFFFFF'):
    s = (f'<path d="{G["rise"]}" fill="none" stroke="{rise_col}" stroke-width="{w}" stroke-dasharray="{dash}" stroke-linecap="round"/>'
         f'<path d="{G["set"]}" fill="none" stroke="{set_col}" stroke-width="{w}" stroke-dasharray="{dash}" stroke-linecap="round"/>')
    if labels:
        for (x, y), t, col in [(G['riseEnd'], 'Sunrise', rise_col), (G['setEnd'], 'Sunset', set_col)]:
            dx = 14 if x > C else -14
            anchor = 'start' if x > C else 'end'
            s += (f'<text x="{f(x + dx)}" y="{f(y + 4)}" text-anchor="{anchor}" font-family="{font}" font-size="13" font-weight="800" fill="{col}" '
                  f'stroke="{halo}" stroke-width="4" paint-order="stroke">{t}</text>')
    return s


def sun_marker(col='#E39A23', halo='#FFFFFF'):
    sl, sb = G['sub']
    r = (90 - sb) / G.get("CLIP", 150) * R
    x, y = pt(sl, r)
    rays = ''.join(f'M{f(x + 11 * math.cos(math.radians(a)))} {f(y + 11 * math.sin(math.radians(a)))}L{f(x + 16 * math.cos(math.radians(a)))} {f(y + 16 * math.sin(math.radians(a)))}' for a in range(0, 360, 45))
    return (f'<g aria-hidden="true"><circle cx="{f(x)}" cy="{f(y)}" r="8" fill="{col}" stroke="{halo}" stroke-width="2"/>'
            f'<path d="{rays}" stroke="{col}" stroke-width="2.2" stroke-linecap="round"/></g>')


def pin(key, label, fill, ink='#FFFFFF', font='Nunito, sans-serif', side=1, halo='#FFFFFF', pill='#1D3557'):
    x, y = G['cities'][key]['xy']
    w = 9 + len(label) * 7.4
    bx = x + 12 if side > 0 else x - 12 - w
    return (f'<g><circle cx="{x}" cy="{y}" r="7" fill="{fill}" stroke="{halo}" stroke-width="2.5"/>'
            f'<rect x="{f(bx)}" y="{f(y - 12)}" width="{f(w)}" height="24" rx="12" fill="{pill}"/>'
            f'<text x="{f(bx + w / 2)}" y="{f(y + 4.5)}" text-anchor="middle" font-family="{font}" font-size="12.5" font-weight="800" fill="{ink}">{label}</text></g>')


def rim_hours(r, col, font, size=12, weight=700, only=None, bold_keys=()):
    out = []
    for z in G['zones']:
        if only and z['k'] not in only:
            continue
        x, y = pt(15 * z['k'], r)
        wgt = 900 if z['k'] in bold_keys else weight
        out.append(f'<text x="{f(x)}" y="{f(y + size * 0.35)}" text-anchor="middle" font-family="{font}" font-size="{size}" font-weight="{wgt}" fill="{col}">{local_label(z["local"])}</text>')
    return ''.join(out)


def svg_open(aria, maxw=720, vb=800, pad=0):
    return f'<svg viewBox="{-pad} {-pad} {vb + 2 * pad} {vb + 2 * pad}" role="img" aria-label="{aria}" style="width: 100%; max-width: {maxw}px; height: auto; display: block; margin: 0 auto">'
