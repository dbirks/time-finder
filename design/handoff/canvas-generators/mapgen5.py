from mn import *

# Sky with no green: dawn rose -> sunrise -> gold -> pale haze -> clear blue -> haze -> late gold -> sunset -> dusk -> night
SKY[:] = [(0, '#141B3D'), (4.5, '#1F275C'), (5.6, '#4A3B7A'), (6.4, '#C9607E'), (7, '#F08A5D'), (8, '#F7B871'), (9.3, '#FAD9A8'),
          (10.4, '#DCE6F3'), (12, '#A9D3F2'), (14.5, '#9CCAEE'), (15.8, '#DCE3F1'), (16.6, '#F7D3A1'), (17.4, '#F4A462'), (18.1, '#E9725A'),
          (18.9, '#B4507F'), (19.8, '#6A4598'), (21, '#34307A'), (22.5, '#1B2150'), (24, '#141B3D')]

THUMB = 'M7 11v9H4v-9h3zM7 11l4-7a2 2 0 0 1 2.6 2.4L12.8 10H18a2 2 0 0 1 2 2.4l-1.3 6A2.5 2.5 0 0 1 16.3 20H7'


def thumb(kind, size=18, color='currentColor'):
    rot = {'up': 0, 'mid': -90, 'down': 180}[kind]
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'
            f'<path d="{THUMB}" transform="rotate({rot} 12 12)"/></svg>')


def thumb_g(kind, x, y, s, color):
    rot = {'up': 0, 'mid': -90, 'down': 180}[kind]
    k = s / 24
    return f'<g transform="translate({f(x)} {f(y)}) scale({k:.3f}) rotate({rot} 12 12)"><path d="{THUMB}" fill="none" stroke="{color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></g>'


CODES = {-11: 'SST', -10: 'HST', -9: 'AKST', -8: 'PST', -7: 'MST', -6: 'CST', -5: 'EST', -4: 'AST', -3: 'ART', -2: 'UTC−2', -1: 'CVT', 0: 'GMT',
         1: 'CET', 2: 'EET', 3: 'MSK', 4: 'GST', 5: 'PKT', 6: 'BST', 7: 'ICT', 8: 'SGT', 9: 'JST', 10: 'AEST', 11: 'AEDT', 12: 'FJT'}


def ring_markers(t):
    """Pills at local 7 AM, noon, 7 PM and midnight on the sky ring, so morning vs evening is obvious."""
    rr, rw = R + t.get('rim_r', 28), t.get('rim_w', 30)
    out = []
    for h, txt in [(7, '7 AM · morning'), (12, 'noon'), (19, '7 PM · evening'), (0, 'midnight')]:
        lon = 15 * (h - 15)
        lon = ((lon + 180) % 360) - 180
        x, y = pt(lon, rr + rw / 2 + 26)
        w = 20 + len(txt) * 7.6
        a, b = pt(lon, rr - rw / 2 - 2), pt(lon, rr + rw / 2 + 8)
        out.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="{t["marker_line"]}" stroke-width="3" stroke-linecap="round"/>'
                   f'<rect x="{f(x - w / 2)}" y="{f(y - 15)}" width="{f(w)}" height="30" rx="15" fill="{sky(h)}" stroke="{t["marker_line"]}" stroke-width="2"/>'
                   f'<text x="{f(x)}" y="{f(y + 5)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="14" font-weight="900" fill="{"#FFFFFF" if h in (0, 19) else "#14223F"}">{txt}</text>')
    return ''.join(out)


def slice_codes(t, skip=(-8, -5, 5, 6)):
    out = []
    for k, code in CODES.items():
        if k in skip:
            continue
        x, y = pt(15 * k, R - 24)
        out.append(f'<text x="{f(x)}" y="{f(y + 4.5)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="13" font-weight="900" fill="{t["code_col"]}" stroke="{t["code_halo"]}" stroke-width="3" paint-order="stroke">{code}</text>')
    return ''.join(out)


def hover_slice(t, k, line1, line2):
    lon = 15 * k
    out = [f'<path d="{sector(lon - 7.5, lon + 7.5, 0, R)}" fill="#FFFFFF" fill-opacity="0.16" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="7 6"/>']
    x, y = pt(lon, R * 0.62)
    w = 210
    out.append(f'<g><rect x="{f(x - w / 2)}" y="{f(y - 30)}" width="{w}" height="60" rx="18" fill="#FFFFFF"/>'
               f'<text x="{f(x)}" y="{f(y - 6)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="16" font-weight="900" fill="#14223F">{line1}</text>'
               f'<text x="{f(x)}" y="{f(y + 16)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="13" font-weight="700" fill="#4A6283">{line2}</text></g>')
    return ''.join(out)


def rating(h, rows):
    loc = [((h + 5 + off) % 24) for _, _, off, _ in rows]
    if not all(7 <= x < 21 for x in loc):
        return 'down'
    return 'up' if any(9 <= x < 17 for x in loc) else 'mid'


ROWS = (('EST', 'Eastern', -5, '10:00 AM'), ('PST', 'Pacific', -8, '7:00 AM'), ('IST', 'India', 5.5, '8:30 PM'))


def daybar5(t, rows=ROWS, width=1300, rowh=44, gap=12, labelw=170, endw=120, sel=(10, 10.25), fs=1.0, step=3, sub=True, ratings=True):
    span = width - labelw - endw
    X = lambda h: labelw + h / 24 * span
    top = 96 if ratings else 58
    nrows = len(rows) + (1 if ratings else 0)
    height = top + nrows * (rowh + gap) + 6 + 34
    ink, lab, hi = t['ink'], t['label'], t['hi']
    o = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="Day bars for Monday 7 December, midnight to midnight Eastern time, shaded like the sky at each team\'s local time. Ratings: 10:00 to 10:30 AM thumbs up, 8:30 to 9:00 PM so-so, other times someone is asleep. Handle at 10:00 AM." style="width: 100%; height: auto; display: block">', '<defs>']
    for code, name, off, local in rows:
        stops = ''.join(f'<stop offset="{h / 24:.4f}" stop-color="{sky(h + 5 + off)}"/>' for h in [x / 4 for x in range(0, 97)])
        o.append(f'<linearGradient id="g{t["id"]}{code}" gradientUnits="userSpaceOnUse" x1="{X(0)}" y1="0" x2="{X(24)}" y2="0">{stops}</linearGradient>')
    o.append('</defs>')
    ly = top - 74 if ratings else 22
    for h in range(0, 25, step):
        lb = {0: 'midnight', 12: 'noon', 24: 'midnight'}.get(h, local_label(h))
        o.append(f'<text x="{f(X(h))}" y="{ly}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{16 * fs if h % 12 == 0 else 14 * fs}" font-weight="{900 if h % 12 == 0 else 700}" fill="{ink if h % 12 == 0 else lab}">{lb}</text>')
    cw = span / 48
    for i, (code, name, off, local) in enumerate(rows):
        y = top + i * (rowh + gap)
        o.append(f'<text x="14" y="{y + rowh * (0.46 if sub else 0.62)}" font-family="Nunito, sans-serif" font-size="{19 * fs}" font-weight="900" fill="{ink}">{code}</text>')
        if sub:
            o.append(f'<text x="14" y="{y + rowh * 0.46 + 18 * fs}" font-family="Nunito, sans-serif" font-size="{12.5 * fs}" font-weight="700" fill="{lab}">{name} · UTC{"+" if off > 0 else "−"}{int(abs(off))}{":30" if abs(off) % 1 else ""}</text>')
        for c in range(48):
            st = f' stroke="{t["block_stroke"]}" stroke-width="1.5"' if t.get('block_stroke') else ''
            o.append(f'<rect x="{f(X(c / 2) + 1.6)}" y="{y}" width="{f(cw - 3.2)}" height="{rowh}" rx="{min(10, rowh / 3)}" fill="url(#g{t["id"]}{code})"{st}/>')
        for L in (0, 7, 12, 19):
            et = (L - 5 - off) % 24
            o.append(f'<text x="{f(X(et) + 5)}" y="{y + rowh - 9}" font-family="Nunito, sans-serif" font-size="{12 * fs}" font-weight="900" fill="#FFFFFF" stroke="#14223F" stroke-width="3" paint-order="stroke">{local_label(L)}</text>')
        if endw >= 60:
            o.append(f'<text x="{width - endw + 16}" y="{y + rowh / 2 + 7}" font-family="Nunito, sans-serif" font-size="{19 * fs}" font-weight="900" fill="{ink}">{local}</text>')
    if ratings:
        y = top + len(rows) * (rowh + gap)
        o.append(f'<text x="14" y="{y + rowh / 2 + 6}" font-family="Nunito, sans-serif" font-size="{16 * fs}" font-weight="900" fill="{ink}">Everyone</text>')
        for c in range(48):
            r = rating(c / 2, rows)
            fill, op = {'up': (hi, 1), 'mid': (hi, 0.45), 'down': (t['empty'], 1)}[r]
            o.append(f'<rect x="{f(X(c / 2) + 1.6)}" y="{y + 8}" width="{f(cw - 3.2)}" height="{rowh - 16}" rx="{min(10, rowh / 3)}" fill="{fill}" fill-opacity="{op}"/>')
        # brackets + rating pills above the bars
        for (h0, h1, kind, txt) in [(10, 10.5, 'up', 'Best'), (20.5, 21, 'mid', 'OK')]:
            x0, x1 = X(h0), X(h1)
            yb = top - 30
            o.append(f'<path d="M{f(x0)} {top - 8}V{yb}H{f(x1)}V{top - 8}" fill="none" stroke="{hi}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" stroke-opacity="{1 if kind == "up" else 0.6}"/>')
            pw = 30 + len(txt) * 9 * fs + 26
            cx = (x0 + x1) / 2
            o.append(f'<rect x="{f(cx - pw / 2)}" y="{yb - 34}" width="{f(pw)}" height="28" rx="14" fill="{hi if kind == "up" else t["card"]}" stroke="{hi}" stroke-width="2"/>'
                     + thumb_g(kind, cx - pw / 2 + 8, yb - 32, 22, t['hi_ink'] if kind == 'up' else hi)
                     + f'<text x="{f(cx - pw / 2 + 36)}" y="{yb - 14}" font-family="Nunito, sans-serif" font-size="{14 * fs}" font-weight="900" fill="{t["hi_ink"] if kind == "up" else hi}">{txt}</text>')
        if endw >= 60:
            o.append(thumb_g('down', width - endw + 14, y + rowh / 2 - 12, 22, lab) + f'<text x="{width - endw + 42}" y="{y + rowh / 2 + 5}" font-family="Nunito, sans-serif" font-size="{12 * fs}" font-weight="800" fill="{lab}">else: asleep</text>')
    # handle with three grip lines
    o.append(f'<rect x="{f(X(sel[0]) - 2)}" y="{top - 8}" width="{f(X(sel[1]) - X(sel[0]) + 4)}" height="{height - top + 2}" rx="6" fill="#FFFFFF" fill-opacity="0.3" stroke="{t["handle"]}" stroke-width="3"/>')
    hx = (X(sel[0]) + X(sel[1])) / 2
    hy = height - 22
    o.append(f'<rect x="{f(hx - 15)}" y="{f(hy - 19)}" width="30" height="38" rx="12" fill="{t["handle"]}"/>'
             f'<path d="M{f(hx - 6)} {f(hy - 8)}v16M{f(hx)} {f(hy - 8)}v16M{f(hx + 6)} {f(hy - 8)}v16" stroke="{t["handle_ink"]}" stroke-width="2.4" stroke-linecap="round"/>')
    o.append('</svg>')
    return ''.join(o)


def zone_glyph(off, size=34, on=False, fg='#3D7BD9', bg='#DCEAF8', land='#FFFFFF', ring='#1D3557'):
    lon = off * 15
    return (f'<svg width="{size}" height="{size}" viewBox="40 40 720 720" aria-hidden="true"><circle cx="400" cy="400" r="330" fill="{bg}"/>'
            f'<use href="#gland" fill="{land}"/><path d="{sector(lon - 7.5, lon + 7.5, 0, R)}" fill="{fg}"/>'
            f'<circle cx="400" cy="400" r="330" fill="none" stroke="{ring}" stroke-width="28"/></svg>')


GLAND = f'<svg width="0" height="0" aria-hidden="true" style="position: absolute"><defs><path id="gland" d="{G["land4"]}"/></defs></svg>'
PIN = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.3"/></svg>'
FLAG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>'

DARK5 = dict(DARK, hi='#FFFFFF', hi_ink='#0D1530')
LIGHT5 = dict(LIGHTT, hi='#1D3557', hi_ink='#FFFFFF')


def tabs(c, active='Map'):
    names = [('Map', 'Polar'), ('Timeline', 'Timeline')]
    return ''.join(f'<button{" aria-pressed=\"true\"" if n == active else ""} style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; font-weight: 900; font-size: 15px; {c["nav_on"] if n == active else c["nav_off"]}">{icon(ic)}{n}</button>' for n, ic in names)


def header5(c, active='Map', extra=''):
    return f'''<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 22px">{blob_logo(*c["logo"])}Time Finder</div>
<nav aria-label="Views" style="display: flex; gap: 4px; padding: 5px; border-radius: 999px; background: {c["card"]}; margin-left: auto">{tabs(c, active)}</nav>{extra}
<div style="display: flex; gap: 8px"><button aria-label="Switch theme" style="width: 50px; height: 50px; border: 0; border-radius: 20px; background: {c["card"]}; color: {c["ink"]}; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 50px; height: 50px; border: 0; border-radius: 20px; background: {c["card"]}; color: {c["ink"]}; display: grid; place-items: center">{SLIDERS}</button></div>
</header>'''


def best5(c):
    def opt(kind, rank, t, sub, sel=False):
        sty = f'background: {c["hi"]}; color: {c["hi_ink"]}' if sel else f'background: {c["card2"]}; color: {c["ink"]}'
        return (f'<button{" aria-pressed=\"true\"" if sel else ""} style="display: flex; align-items: center; gap: 12px; width: 100%; min-height: 62px; padding: 10px 14px; border: 0; border-radius: 20px; text-align: left; {sty}">'
                f'{thumb(kind, 22)}<span style="flex: 1"><span style="display: block; font-weight: 900; font-size: 17px">{t}</span><span style="display: block; font-size: 12px; font-weight: 700; opacity: 0.85">{sub}</span></span><span style="font-size: 12px; font-weight: 900; opacity: 0.7">#{rank}</span></button>')
    return f'''<div style="padding: 18px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column; gap: 10px">
<h2 style="margin: 0; font-size: 16px; font-weight: 900">Best times</h2>
{opt("up", 1, "10:00 AM ET", "Everyone awake · New York at work", True)}{opt("up", 2, "10:15 AM ET", "Same fit, 15 min later")}{opt("mid", 3, "8:30 PM ET", "Everyone awake · nobody at work · India Tue")}
<div style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: {c["muted"]}">{thumb("down", 18)}Every other time, someone is asleep.</div>
</div>'''


def chips5(c, codes=(('PST', -8, 7), ('EST', -5, 10), ('IST', 5.5, 20.5))):
    return ''.join(
        f'<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 6px 0 8px; border-radius: 999px; background: {c["chip"]}; font-weight: 900; font-size: 15px">'
        f'{zone_glyph(off, 28, fg=sky(h), bg="#1B2A55" if c is DARK5 else "#DCEAF8", land="#3C5A98" if c is DARK5 else "#FFFFFF", ring=c["card"])}{code}'
        f'<button aria-label="Remove {code}" style="width: 30px; height: 30px; border: 0; border-radius: 999px; background: {c["card"]}; color: {c["ink"]}; font-size: 16px; line-height: 1">×</button></span>'
        for code, off, h in codes)


def dropdown(c, query, groups, uid, width='100%'):
    """groups: list of (title, [ (kind, title, sub, right, off_or_None, selected) ])"""
    inner = []
    for title, items in groups:
        inner.append(f'<li role="presentation" style="padding: 10px 12px 4px; font-size: 11px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; color: {c["muted"]}">{title}</li>')
        for kind, t1, t2, right, off, sel in items:
            if kind == 'zone':
                ic = zone_glyph(off, 34, fg=c['accent'] if c is LIGHT5 else '#9CC2FF', bg='#1B2A55' if c is DARK5 else '#DCEAF8', land='#3C5A98' if c is DARK5 else '#FFFFFF', ring=c['card'])
            else:
                ic = f'<span style="width: 34px; height: 34px; border-radius: 12px; background: {c["chip"]}; display: grid; place-items: center; color: {c["ink"]}">{PIN if kind == "city" else FLAG}</span>'
            inner.append(f'<li role="option" aria-selected="{"true" if sel else "false"}" style="display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 16px; {"background: " + c["chip"] if sel else ""}">{ic}'
                         f'<span style="flex: 1; min-width: 0"><span style="display: block; font-weight: 900; font-size: 15px">{t1}</span><span style="display: block; font-size: 12px; font-weight: 700; color: {c["muted"]}">{t2}</span></span>'
                         f'<span style="font-size: 13px; font-weight: 900; white-space: nowrap">{right}</span></li>')
    return f'''<div style="width: {width}">
<div style="display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 0 16px; border-radius: 20px; background: {c["card2"]}; box-shadow: inset 0 0 0 3px {c["accent"]}; color: {c["muted"]}">{SEARCH}<input id="{uid}" value="{query}" role="combobox" aria-expanded="true" aria-controls="{uid}-list" aria-label="Search zones, cities or countries" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 18px; font-weight: 900; color: {c["ink"]}"></div>
<ul id="{uid}-list" role="listbox" aria-label="Matches for {query}" style="list-style: none; margin: 8px 0 0; padding: 6px; border-radius: 22px; background: {c["card"]}; box-shadow: 0 12px 30px rgba(0,0,0,0.18)">{"".join(inner)}</ul>
</div>'''
