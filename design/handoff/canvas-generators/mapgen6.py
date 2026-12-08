from mapgen5 import *

# --- new icons ---------------------------------------------------------------
MAPICON = ('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
           '<circle cx="12" cy="12" r="9.2"/><path d="M12 12V2.8M12 12l7.9 4.6M12 12l-7.9 4.6"/>'
           '<path d="M6.6 9.4c1.2-1.8 3.4-2.2 4.4-1 .8 1-.2 2-1.4 2.2-1.3.2-1.2 1.6-2.4 1.6-.9 0-1.3-1.6-.6-2.8z" fill="currentColor" stroke="none"/>'
           '<path d="M14.6 13.6c1.4-.6 3 .1 3.2 1.3.2 1.1-1.2 1.5-2.3 1.2-1-.3-2-1.6-.9-2.5z" fill="currentColor" stroke="none"/></svg>')
EXPAND = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>'
SHARE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>'
RISE_P = 'M3 18h18M7 18a5 5 0 0 1 10 0M12 3.5v5M9.5 6 12 3.5 14.5 6'
SET_P = 'M3 18h18M7 18a5 5 0 0 1 10 0M12 3.5v5M9.5 6 12 8.5 14.5 6'


def glyph_g(pathd, x, y, s, col, w=2.4):
    return f'<g transform="translate({f(x)} {f(y)}) scale({s / 24:.3f})"><path d="{pathd}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/></g>'


def sun_glyph(kind, x, y, s, col):
    k = s / 24
    arrow = 'M20.5 3.5v7M17.8 6.2l2.7-2.7 2.7 2.7' if kind == 'rise' else 'M20.5 3.5v7M17.8 7.8l2.7 2.7 2.7-2.7'
    return (f'<g transform="translate({f(x)} {f(y)}) scale({k:.3f})"><path d="M2 18.5h16" stroke="{col}" stroke-width="2.6" stroke-linecap="round"/>'
            f'<path d="M4.5 18.5a5.5 5.5 0 0 1 11 0z" fill="{col}"/><path d="{arrow}" fill="none" stroke="{col}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>')


def ring_markers6(t):
    rr, rw = R + t.get('rim_r', 28), t.get('rim_w', 30)
    out = []
    for h, txt, gl in [(7, '7 AM morning', RISE_P), (12, 'noon', None), (19, '7 PM evening', SET_P), (0, 'midnight', None)]:
        lon = ((15 * (h - 15) + 180) % 360) - 180
        x, y = pt(lon, rr + rw / 2 + 28)
        tw = len(txt) * 7.7
        w = 22 + tw + (26 if gl else 0)
        a, b = pt(lon, rr - rw / 2 - 2), pt(lon, rr + rw / 2 + 10)
        ink = '#FFFFFF' if h in (0, 19) else '#14223F'
        out.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="{t["marker_line"]}" stroke-width="3" stroke-linecap="round"/>'
                   f'<rect x="{f(x - w / 2)}" y="{f(y - 16)}" width="{f(w)}" height="32" rx="16" fill="{sky(h)}" stroke="{t["marker_line"]}" stroke-width="2"/>')
        tx = x - w / 2 + 11
        if gl:
            out.append(sun_glyph('rise' if h == 7 else 'set', tx, y - 12, 24, ink))
            tx += 28
        out.append(f'<text x="{f(tx)}" y="{f(y + 5)}" font-family="Nunito, sans-serif" font-size="14" font-weight="900" fill="{ink}">{txt}</text>')
    return ''.join(out)


def hover_slice6(t, k, title, sub, utc=15.0):
    """Hovered slice: a bolder, rounded version of its own sky color, lifted a little, with a label."""
    lon = 15 * k
    col = sky(utc + k)
    mid = ang(lon)
    dx, dy = 10 * math.cos(mid), 10 * math.sin(mid)
    d = sector(lon - 7.5 + 0.8, lon + 7.5 - 0.8, 34, R - 6)
    out = [f'<g transform="translate({f(dx)} {f(dy)})" filter="url(#lift{t["id"]})"><path d="{d}" fill="{col}" stroke="{col}" stroke-width="12" stroke-linejoin="round"/>'
           f'<path d="{d}" fill="none" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="3" stroke-linejoin="round" stroke-dasharray="1 0"/></g>']
    x, y = pt(lon, R * 0.6)
    x += dx; y += dy
    w = 220
    out.append(f'<g><rect x="{f(x - w / 2)}" y="{f(y - 31)}" width="{w}" height="62" rx="20" fill="#FFFFFF"/>'
               f'<text x="{f(x)}" y="{f(y - 6)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="16" font-weight="900" fill="#14223F">{title}</text>'
               f'<text x="{f(x)}" y="{f(y + 16)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="13" font-weight="700" fill="#4A6283">{sub}</text></g>')
    return ''.join(out)


# --- teams ------------------------------------------------------------------
T6 = [('PST', (-127.5, -112.5), -8, 'Pacific', 'la', '7:00 AM'), ('EST', (-82.5, -67.5), -5, 'Eastern', 'ny', '10:00 AM'),
      ('BRT', (-52.5, -37.5), -3, 'São Paulo', None, '12:00 PM'), ('GMT', (-7.5, 7.5), 0, 'London', 'lon', '3:00 PM'),
      ('CET', (7.5, 22.5), 1, 'Berlin', 'ber', '4:00 PM'), ('IST', (75, 90), 5.5, 'India', 'kol', '8:30 PM')]
ROWS6 = tuple((code, name, off, local) for code, _, off, name, _, local in T6)
ROWS3 = ROWS


def windows(rows, step=0.25):
    out, cur = [], None
    for q in range(int(24 / step)):
        h = q * step
        r = rating(h, rows)
        if r != 'down' and (cur is None or cur[2] != r):
            if cur:
                out.append(cur)
            cur = [h, h + step, r]
        elif r != 'down':
            cur[1] = h + step
        elif cur:
            out.append(cur); cur = None
    if cur:
        out.append(cur)
    return out


def daybar6(t, rows=ROWS3, width=1300, rowh=44, gap=12, labelw=170, endw=120, sel=(10, 10.25), fs=1.0, step=3, sub=True, per_hour=False, ratings=True, marks=(0, 7, 12, 19)):
    span = width - labelw - endw
    X = lambda h: labelw + h / 24 * span
    top = 96 if ratings else 58
    nrows = len(rows) + (1 if ratings else 0)
    height = top + nrows * (rowh + gap) + 6 + 34
    ink, lab, hi = t['ink'], t['label'], t['hi']
    win = windows(rows)
    desc = '; '.join(f'{local_label(int(a))}{":%02d" % int(a % 1 * 60) if a % 1 else ""} to {local_label(int(b))}{":%02d" % int(b % 1 * 60) if b % 1 else ""} {"best" if r == "up" else "OK"}' for a, b, r in win) or 'no time works for everyone'
    o = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="Day bars, midnight to midnight Eastern time, shaded like the sky at each zone\'s local time, for {", ".join(r[0] for r in rows)}. Everyone row: {desc}. Handle at 10:00 AM." style="width: 100%; height: auto; display: block">', '<defs>']
    for code, name, off, local in rows:
        stops = ''.join(f'<stop offset="{h / 24:.4f}" stop-color="{sky(h + 5 + off)}"/>' for h in [x / 4 for x in range(0, 97)])
        o.append(f'<linearGradient id="g{t["id"]}{code}" gradientUnits="userSpaceOnUse" x1="{X(0)}" y1="0" x2="{X(24)}" y2="0">{stops}</linearGradient>')
    o.append('</defs>')
    ly = top - 74 if ratings else 22
    for h in range(0, 25, step):
        lb = {0: 'midnight', 12: 'noon', 24: 'midnight'}.get(h, local_label(h))
        o.append(f'<text x="{f(X(h))}" y="{ly}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{16 * fs if h % 12 == 0 else 14 * fs}" font-weight="{900 if h % 12 == 0 else 700}" fill="{ink if h % 12 == 0 else lab}">{lb}</text>')
    n = 24 if per_hour else 48
    cw = span / n
    pad = 2.2 if per_hour else 1.6
    for i, (code, name, off, local) in enumerate(rows):
        y = top + i * (rowh + gap)
        o.append(f'<text x="14" y="{y + rowh * (0.46 if sub else 0.66)}" font-family="Nunito, sans-serif" font-size="{19 * fs}" font-weight="900" fill="{ink}">{code}</text>')
        if sub:
            o.append(f'<text x="14" y="{y + rowh * 0.46 + 18 * fs}" font-family="Nunito, sans-serif" font-size="{12.5 * fs}" font-weight="700" fill="{lab}">{name} · UTC{"+" if off > 0 else "−" if off < 0 else "±"}{int(abs(off))}{":30" if abs(off) % 1 else ""}</text>')
        st = f' stroke="{t["block_stroke"]}" stroke-width="1.5"' if t.get('block_stroke') else ''
        for cidx in range(n):
            o.append(f'<rect x="{f(X(cidx * 24 / n) + pad)}" y="{y}" width="{f(cw - 2 * pad)}" height="{rowh}" rx="{min(12, rowh / 3)}" fill="url(#g{t["id"]}{code})"{st}/>')
        for L in marks:
            et = (L - 5 - off) % 24
            o.append(f'<text x="{f(X(et) + 5)}" y="{y + rowh - 9 * min(fs, 1.3)}" font-family="Nunito, sans-serif" font-size="{12 * fs}" font-weight="900" fill="#FFFFFF" stroke="#14223F" stroke-width="3" paint-order="stroke">{local_label(L)}</text>')
        if endw >= 60:
            o.append(f'<text x="{width - endw + 16}" y="{y + rowh / 2 + 7}" font-family="Nunito, sans-serif" font-size="{19 * fs}" font-weight="900" fill="{ink}">{local}</text>')
    if ratings:
        y = top + len(rows) * (rowh + gap)
        o.append(f'<text x="14" y="{y + rowh * 0.62}" font-family="Nunito, sans-serif" font-size="{16 * fs}" font-weight="900" fill="{ink}">Everyone</text>')
        for cidx in range(n):
            h = cidx * 24 / n
            rs = [rating(h + d, rows) for d in ((0, 0.5) if per_hour else (0,))]
            r = 'up' if 'up' in rs and all(x != 'down' for x in rs) else ('mid' if all(x != 'down' for x in rs) else ('part' if any(x != 'down' for x in rs) else 'down'))
            fill, op = {'up': (hi, 1), 'mid': (hi, 0.45), 'part': (hi, 0.6), 'down': (t['empty'], 1)}[r]
            o.append(f'<rect x="{f(X(h) + pad)}" y="{y + 8}" width="{f(cw - 2 * pad)}" height="{rowh - 16}" rx="{min(12, rowh / 3)}" fill="{fill}" fill-opacity="{op}"/>')
        for a, b, r in win:
            x0, x1 = X(a), X(b)
            yb = top - 30
            o.append(f'<path d="M{f(x0)} {top - 8}V{yb}H{f(x1)}V{top - 8}" fill="none" stroke="{hi}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" stroke-opacity="{1 if r == "up" else 0.6}"/>')
            txt = 'Best' if r == 'up' else 'OK'
            pw = (36 if r == 'up' else 14) + len(txt) * 9 * fs + 16
            cx = (x0 + x1) / 2
            o.append(f'<rect x="{f(cx - pw / 2)}" y="{yb - 34}" width="{f(pw)}" height="28" rx="14" fill="{hi if r == "up" else t["card"]}" stroke="{hi}" stroke-width="2"/>')
            if r == 'up':
                o.append(thumb_g('up', cx - pw / 2 + 8, yb - 32, 22, t['hi_ink']) + f'<text x="{f(cx - pw / 2 + 36)}" y="{yb - 14}" font-family="Nunito, sans-serif" font-size="{14 * fs}" font-weight="900" fill="{t["hi_ink"]}">{txt}</text>')
            else:
                o.append(f'<text x="{f(cx)}" y="{yb - 14}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{14 * fs}" font-weight="900" fill="{hi}">{txt}</text>')
    o.append(f'<rect x="{f(X(sel[0]) - 2)}" y="{top - 8}" width="{f(X(sel[1]) - X(sel[0]) + 4)}" height="{height - top - 26}" rx="6" fill="none" stroke="{t["handle"]}" stroke-width="2.5"/>')
    hx, hy = (X(sel[0]) + X(sel[1])) / 2, height - 22
    o.append(f'<rect x="{f(hx - 15)}" y="{f(hy - 19)}" width="30" height="38" rx="12" fill="{t["handle"]}"/>'
             f'<path d="M{f(hx - 6)} {f(hy - 8)}v16M{f(hx)} {f(hy - 8)}v16M{f(hx + 6)} {f(hy - 8)}v16" stroke="{t["handle_ink"]}" stroke-width="2.4" stroke-linecap="round"/>')
    o.append('</svg>')
    return ''.join(o)


def best6(c, items):
    def opt(kind, t, sub, sel):
        sty = f'background: {c["hi"]}; color: {c["hi_ink"]}' if sel else f'background: {c["card2"]}; color: {c["ink"]}'
        lead = thumb('up', 22) if kind == 'up' else '<span style="width: 22px; text-align: center; font-weight: 900; font-size: 13px">OK</span>'
        return (f'<button{" aria-pressed=\"true\"" if sel else ""} style="display: flex; align-items: center; gap: 12px; width: 100%; min-height: 60px; padding: 10px 14px; border: 0; border-radius: 20px; text-align: left; {sty}">'
                f'{lead}<span style="flex: 1"><span style="display: block; font-weight: 900; font-size: 17px">{t}</span><span style="display: block; font-size: 12px; font-weight: 700; opacity: 0.85">{sub}</span></span></button>')
    return f'''<div style="display: flex; flex-direction: column; gap: 10px">
<h2 style="margin: 0; font-size: 16px; font-weight: 900">Best times</h2>
{"".join(opt(k, a, b, i == 0) for i, (k, a, b) in enumerate(items))}
</div>'''


def header6(c, right=''):
    return f'''<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 22px">{blob_logo(*c["logo"])}Time Finder</div>
<div style="margin-left: auto; display: flex; gap: 8px; align-items: center">{right}
<button style="display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 18px; border: 0; border-radius: 999px; background: {c["card"]}; color: {c["ink"]}; font-weight: 900; font-size: 15px">{SHARE}Share link</button>
<button aria-label="Switch theme" style="width: 48px; height: 48px; border: 0; border-radius: 18px; background: {c["card"]}; color: {c["ink"]}; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 48px; height: 48px; border: 0; border-radius: 18px; background: {c["card"]}; color: {c["ink"]}; display: grid; place-items: center">{SLIDERS}</button></div>
</header>'''


def chip6(c, code, off, h, name):
    dark = c.get('scheme') == 'dark'
    return (f'<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 6px 0 8px; border-radius: 999px; background: {c["chip"]}; font-weight: 900; font-size: 15px; white-space: nowrap">'
            f'{zone_glyph(off, 28, fg=sky(h), bg="#1B2A55" if dark else "#DCEAF8", land="#3C5A98" if dark else "#FFFFFF", ring=c["chip"])}{code}<span style="font-size: 12px; font-weight: 700; color: {c["muted"]}">{name}</span>'
            f'<button aria-label="Remove {name}" style="width: 30px; height: 30px; border: 0; border-radius: 999px; background: {c["card"]}; color: {c["ink"]}; font-size: 16px; line-height: 1">×</button></span>')


def zone_list(c, items, max_h=104, fade_to=None):
    """Chips that wrap to two rows, then scroll, with a soft shadow hinting there's more."""
    fade = fade_to or c['bg']
    chips = ''.join(chip6(c, *it) for it in items)
    return f'''<div style="position: relative">
<div role="list" aria-label="Zones in this meeting" style="display: flex; flex-wrap: wrap; gap: 8px; max-height: {max_h}px; overflow-y: auto; padding-bottom: 14px">{chips}</div>
<div aria-hidden="true" style="position: absolute; left: 0; right: 0; bottom: 0; height: 26px; pointer-events: none; background: linear-gradient(rgba(0,0,0,0), {fade}); border-bottom: 2px solid {c["line"]}"></div>
</div>'''


ZCHIPS6 = [('PST', -8, 7, 'Pacific'), ('EST', -5, 10, 'Eastern'), ('BRT', -3, 12, 'São Paulo'), ('GMT', 0, 15, 'London'), ('CET', 1, 16, 'Berlin'), ('IST', 5.5, 20.5, 'India')]
