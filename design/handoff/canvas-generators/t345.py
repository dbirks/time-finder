from t12 import *

OUT = sys.argv[1]


def t3():
    c = DARK6
    variants = [
        ('A · Dark land, sky in the ocean', 'Continents match the page; the ocean carries the colors. Calm, reads as a silhouette.', dict(MAPD, id='VA')),
        ('B · Light land (round 5)', 'Continents bright, slices tinted. Busier; the land competes with the sky colors.', dict(MAPDARK, id='VB', marker_line='#0D1530', code_col='#9DB7E6', code_halo='#13204A', sunmoon=False, skip_hours=(0, 7, 12, 19))),
        ('C · Dark land, no coastline', 'Same as A without outlines: softer, more “poster”, a little less map-like.', dict(MAPD, id='VC', coast='#101B3E', big_col='#5C78B8')),
        ('D · Light mode, navy land', 'Navy continents on a pale sky. Strong contrast; good for printing or sharing.', dict(MAPL, id='VD')),
    ]
    cols = []
    for title, note, mt in variants:
        mt = dict(mt, pad=100, maxw=320, lift=8, rim_labels=False, badge_fs=24)
        mt['extras'] = [hover_slice6(mt, 9, 'Add JST', 'Tokyo · 12:00 AM')]
        bg = '#E8F1FB' if mt['id'] == 'VD' else c['bg']
        ink = '#1D3557' if mt['id'] == 'VD' else c['ink']
        cols.append(f'<figure style="margin: 0; flex: 1 1 300px; min-width: 0; padding: 14px; border-radius: 32px; background: {bg}; color: {ink}; display: flex; flex-direction: column; gap: 10px">{map4(mt, aria=title)}'
                    f'<figcaption><div style="font-size: 18px; font-weight: 900">{title}</div><div style="font-size: 14px; line-height: 1.45; font-weight: 700; opacity: 0.8">{note}</div></figcaption></figure>')
    body = f'''<div style="width: 1440px; height: 980px; box-sizing: border-box; padding: 40px 44px; background: #0A1128; color: {c["ink"]}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 24px">
<div><h1 style="margin: 0; font-size: 32px; font-weight: 900">Land and ocean colors</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: {c["muted"]}">Same moment, four treatments. T1 and T2 use A; T2L uses D.</p></div>
<div style="display: flex; gap: 18px; align-items: flex-start">{"".join(cols)}</div>
</div>'''
    write('MapColors.dc.html', page('Time Finder — T3 · Map colors', 'family=Nunito:wght@600;700;800;900', body, 1440, 980))


def wedge_demo(state):
    C0, R0 = 130, 120
    a0, a1 = -112, -68

    def p(a, r):
        return 130 + r * math.cos(math.radians(a)), 150 + r * math.sin(math.radians(a))
    def sec(a, b, r0, r1, dx=0, dy=0):
        A, B, Cc, D = p(a, r1), p(b, r1), p(b, r0), p(a, r0)
        return f'M{f(A[0] + dx)} {f(A[1] + dy)}A{r1} {r1} 0 0 1 {f(B[0] + dx)} {f(B[1] + dy)}L{f(Cc[0] + dx)} {f(Cc[1] + dy)}A{r0} {r0} 0 0 0 {f(D[0] + dx)} {f(D[1] + dy)}Z'
    s = ['<svg viewBox="0 0 260 170" aria-hidden="true" style="width: 100%; height: auto; display: block">',
         '<defs><filter id="dd" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#000" flood-opacity="0.5"/></filter></defs>']
    for a, b in [(-155, -113.5), (-66.5, -25)]:
        s.append(f'<path d="{sec(a, b, 18, 130)}" fill="#30477F"/>')
    col = sky(17.3)
    if state == 'idle':
        s.append(f'<path d="{sec(a0 + 1.5, a1 - 1.5, 18, 130)}" fill="#30477F"/><text x="130" y="42" text-anchor="middle" font-family="Nunito" font-size="14" font-weight="900" fill="#AFC6F0">CET</text>')
    elif state == 'hover':
        s.append(f'<g transform="translate(0 -8)" filter="url(#dd)"><path d="{sec(a0 + 2, a1 - 2, 26, 122)}" fill="{col}" stroke="{col}" stroke-width="12" stroke-linejoin="round"/><path d="{sec(a0 + 2, a1 - 2, 26, 122)}" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round"/></g><text x="130" y="38" text-anchor="middle" font-family="Nunito" font-size="14" font-weight="900" fill="#14223F">CET</text>')
    elif state == 'added':
        s.append(f'<path d="{sec(a0, a1, 18, 130)}" fill="{col}" fill-opacity="0.85" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/><rect x="92" y="54" width="76" height="28" rx="14" fill="#0D1530" stroke="#FFFFFF" stroke-width="2"/><text x="130" y="73" text-anchor="middle" font-family="Nunito" font-size="14" font-weight="900" fill="#FFFFFF">CET 5p</text>')
    else:
        s.append(f'<g transform="translate(0 -14)" filter="url(#dd)"><path d="{sec(a0, a1, 18, 130)}" fill="{col}" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/><rect x="92" y="54" width="76" height="28" rx="14" fill="#FFFFFF"/><text x="130" y="73" text-anchor="middle" font-family="Nunito" font-size="14" font-weight="900" fill="#0D1530">CET 5p</text></g>')
    s.append('</svg>')
    return ''.join(s)


def t4():
    c = DARK6
    INK, MUTED = c['ink'], c['muted']
    states = ''.join(f'<figure style="margin: 0; flex: 1 1 200px; padding: 14px; border-radius: 26px; background: {c["card"]}">{wedge_demo(k)}<figcaption style="margin-top: 6px"><div style="font-weight: 900; font-size: 16px">{t}</div><div style="font-size: 13px; font-weight: 700; color: {MUTED}">{n}</div></figcaption></figure>'
                     for k, t, n in [('idle', 'Idle', 'Code in light blue, thin gap'), ('hover', 'Hover', 'Bolder, rounded, its own sky color'), ('added', 'Added', 'Outlined, badge with local time'), ('lifted', 'Selected', 'Lifted with a shadow')])

    def icon_cell(svg, name, note):
        return f'<div style="display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 20px; background: {c["card"]}"><span style="width: 44px; height: 44px; border-radius: 14px; background: {c["card2"]}; display: grid; place-items: center; color: {INK}">{svg}</span><span><span style="display: block; font-weight: 900">{name}</span><span style="display: block; font-size: 13px; font-weight: 700; color: {MUTED}">{note}</span></span></div>'
    rise = f'<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">{sun_glyph("rise", 1, 1, 24, INK)}</svg>'
    sset = f'<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">{sun_glyph("set", 1, 1, 24, INK)}</svg>'
    icons = ''.join([icon_cell(MAPICON, 'Map', 'Top-down pie with land, not a flat map'), icon_cell(icon('Timeline', 20), 'Timeline', 'Rows lined up'),
                     icon_cell(EXPAND, 'Bigger map', 'Corners out: clearly “enlarge”'), icon_cell(SHARE, 'Share link', 'Copies a link with the zones'),
                     icon_cell(rise, 'Morning', 'Sun rising, arrow up'), icon_cell(sset, 'Evening', 'Sun setting, arrow down')])
    ratings = f'''<div style="display: flex; flex-wrap: wrap; gap: 14px; align-items: center">
<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 16px; border-radius: 999px; background: #FFFFFF; color: #0D1530; font-weight: 900">{thumb("up", 20)}Best</span><span style="font-size: 14px; font-weight: 700; color: {MUTED}">everyone 7 AM–9 PM and someone at work</span>
<span style="display: inline-flex; align-items: center; min-height: 40px; padding: 0 16px; border-radius: 999px; border: 2px solid #FFFFFF; font-weight: 900">OK</span><span style="font-size: 14px; font-weight: 700; color: {MUTED}">everyone awake, nobody at work</span>
<span style="font-size: 14px; font-weight: 700; color: {MUTED}">Times when someone's asleep get no label at all.</span></div>'''
    order = ''.join(f'<li style="padding: 3px 0">{x}</li>' for x in [
        '<b>Exact code match</b> (“ist”, “pst”) → zone codes first, every meaning listed.',
        '<b>No code match</b> → cities and countries ranked together by how well they match: whole word beats prefix beats fuzzy; ties go to bigger cities.',
        '“par” → Paris, then Paraguay. “india” → India (country), then cities. “kolk” → Kolkata.',
        'Offsets (“+5:30”) and IANA names (“Asia/Kolkata”) work too.'])
    body = f'''<div style="width: 1440px; height: 980px; box-sizing: border-box; padding: 40px 44px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 22px">
<h1 style="margin: 0; font-size: 32px; font-weight: 900">Details</h1>
<section><h2 style="margin: 0 0 10px; font-size: 18px; font-weight: 900">Slice states</h2><div style="display: flex; gap: 14px">{states}</div></section>
<div style="display: flex; gap: 28px; align-items: flex-start">
<section style="flex: 1 1 0; min-width: 0"><h2 style="margin: 0 0 10px; font-size: 18px; font-weight: 900">Icons</h2><div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px">{icons}</div></section>
<section style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 18px"><div><h2 style="margin: 0 0 10px; font-size: 18px; font-weight: 900">Ratings</h2>{ratings}</div>
<div><h2 style="margin: 0 0 8px; font-size: 18px; font-weight: 900">Search order</h2><ol style="margin: 0; padding-left: 22px; font-size: 14px; line-height: 1.5; font-weight: 700; color: #C3D1EA">{order}</ol></div></section>
</div>
</div>'''
    write('Details.dc.html', page('Time Finder — T4 · Details', 'family=Nunito:wght@600;700;800;900', body, 1440, 980))


def t5():
    c = DARK6
    INK, MUTED = c['ink'], c['muted']
    M1 = map4(dict(MAPD, id='Q1', maxw=330, pad=70, rim_labels=False, badge_fs=30, lift=0, extras=[]), teams=[TEAMS4[1]], aria='Only EST added.')
    M3 = map4(dict(MAPD, id='Q3', maxw=330, pad=70, rim_labels=False, badge_fs=28, lift=10, extras=[]), teams=T6, aria='Six zones lifted at 10:00 AM ET.')
    BT = dict(id='Q2', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', hi='#FFFFFF', hi_ink='#0D1530', card=c['card'], block_stroke='rgba(255,255,255,0.14)')
    BARS = daybar6(BT, rows=ROWS6, width=700, rowh=56, gap=10, labelw=100, endw=10, fs=1.6, step=6, sub=False, per_hour=True, marks=(7, 19))
    chips_row = ''.join(chip6(c, *z) for z in ZCHIPS6)

    def phone(title, inner):
        return f'''<div style="width: 390px; height: 844px; box-sizing: border-box; flex: none; border-radius: 52px; border: 10px solid #070B18; background: {c["bg"]}; overflow: hidden; display: flex; flex-direction: column">
<div style="padding: 18px 16px 8px; display: flex; align-items: center; gap: 8px">{blob_logo(*c["logo"])}<span style="font-weight: 900; font-size: 17px">{title}</span><button aria-label="Settings" style="margin-left: auto; width: 44px; height: 44px; border: 0; border-radius: 16px; background: {c["card"]}; color: {INK}; display: grid; place-items: center">{SLIDERS}</button></div>
<div style="flex: 1; min-height: 0; padding: 0 14px 16px; display: flex; flex-direction: column; gap: 12px">{inner}</div></div>'''

    p1 = phone('Add zones', f'''<div style="display: flex; align-items: center; gap: 8px; min-height: 54px; padding: 0 16px; border-radius: 999px; background: {c["card"]}; box-shadow: inset 0 0 0 3px #9CC2FF; color: {MUTED}">{SEARCH}<label for="t5a" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Add a zone</label><input id="t5a" placeholder="EST, Tokyo, India…" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 17px; font-weight: 800; color: {INK}"></div>
<div style="display: flex; gap: 8px; align-items: center">{chip6(c, "EST", -5, 10, "Eastern")}</div>
{M1}<p style="margin: 0; text-align: center; font-size: 14px; font-weight: 700; color: {MUTED}">Or tap a slice</p>''')
    p2 = phone('Lined up', f'''<div style="position: relative"><div role="list" aria-label="Zones" style="display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px">{chips_row}</div><div aria-hidden="true" style="position: absolute; top: 0; right: 0; bottom: 4px; width: 44px; pointer-events: none; background: linear-gradient(90deg, rgba(13,21,48,0), {c["bg"]})"></div></div>
<div style="padding: 10px 8px 4px; border-radius: 24px; background: {c["card"]}">{BARS}</div>
{best6(c, [("up", "10:00 AM ET", "All six awake · 4 at work"), ("up", "10:15 AM ET", "Same fit")])}''')
    p3 = phone('Pick it', f'''{M3}
<div style="padding: 18px; border-radius: 28px; background: #FFFFFF; color: #0D1530; display: flex; flex-direction: column; gap: 6px">
<span style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 900">{thumb("up", 20)}BEST FOR ALL SIX</span>
<span style="font-size: 28px; font-weight: 900">10:00 AM ET · Mon</span>
<span style="font-size: 13px; font-weight: 700; color: #4A6283">7 AM LA · 3 PM London · 8:30 PM Kolkata</span>
<button style="margin-top: 6px; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 52px; border: 0; border-radius: 999px; background: #0D1530; color: #FFFFFF; font-weight: 900; font-size: 16px">{SHARE}Share link</button>
<div style="display: flex; gap: 8px"><button style="flex: 1; min-height: 46px; border: 2px solid #0D1530; border-radius: 999px; background: transparent; color: #0D1530; font-weight: 900; font-size: 15px">Copy text</button><button style="flex: 1; min-height: 46px; border: 2px solid #0D1530; border-radius: 999px; background: transparent; color: #0D1530; font-weight: 900; font-size: 15px">.ics</button></div>
</div>''')
    ARROW = '<svg width="56" height="24" viewBox="0 0 56 24" aria-hidden="true"><path d="M2 12h48M40 3l10 9-10 9" fill="none" stroke="#9CC2FF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    body = f'''<div style="width: 1440px; height: 1000px; box-sizing: border-box; padding: 40px 48px; background: #0A1128; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 24px">
{GLAND}
<div><h1 style="margin: 0; font-size: 32px; font-weight: 900">Phone: one chunk per hour, zones scroll sideways</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: {MUTED}">Six zones: the chips scroll with a fade at the edge; the bars use 24 hour blocks instead of 48. No tabs: the screens follow the flow.</p></div>
<div style="display: flex; align-items: center; justify-content: space-between">{p1}{ARROW}{p2}{ARROW}{p3}</div>
</div>'''
    write('PhoneV2.dc.html', page('Time Finder — T5 · Phone v2', 'family=Nunito:wght@600;700;800;900', body, 1440, 1000))


if __name__ == '__main__':
    t3(); t4(); t5()
