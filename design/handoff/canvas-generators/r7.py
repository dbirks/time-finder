from t12 import *

OUT = sys.argv[1]
c = DARK6
INK, MUTED = c['ink'], c['muted']
GOLD, NIGHTC = sky(17.3), sky(0.5)


def vivid(hexc, lift=0.0):
    import colorsys
    r, g, b = [int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    s = min(1, s * 1.5 + 0.35); l = max(0.6, min(0.74, l + 0.08)) + lift
    r, g, b = colorsys.hls_to_rgb(h, l, s)
    return '#%02X%02X%02X' % (round(r * 255), round(g * 255), round(b * 255))


def wsec(a, b, r0, r1, cx=150, cy=170, dx=0, dy=0):
    p = lambda ang, r: (cx + r * math.cos(math.radians(ang)) + dx, cy + r * math.sin(math.radians(ang)) + dy)
    A, B, Cc, D = p(a, r1), p(b, r1), p(b, r0), p(a, r0)
    return f'M{f(A[0])} {f(A[1])}A{r1} {r1} 0 0 1 {f(B[0])} {f(B[1])}L{f(Cc[0])} {f(Cc[1])}A{r0} {r0} 0 0 0 {f(D[0])} {f(D[1])}Z'


def wedges(style):
    s = ['<svg viewBox="0 0 300 190" aria-hidden="true" style="width: 100%; height: auto; display: block"><defs><filter id="sh' + style + '" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#000" flood-opacity="0.5"/></filter>'
         f'<filter id="gl{style}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter></defs>']
    slices = [(-160, -128), (-127, -95), (-94, -62), (-61, -29)]
    for i, (a, b) in enumerate(slices):
        base = [sky(14), GOLD, sky(19.5), sky(22)][i]
        s.append(f'<path d="{wsec(a, b, 22, 150)}" fill="{base}" fill-opacity="0.55"/>')
    a, b = slices[1]
    v = vivid(GOLD)
    if style == 'rim':
        s.append(f'<path d="{wsec(a + 3, b - 3, 30, 143)}" fill="{v}" fill-opacity="0.22" stroke="{v}" stroke-width="7" stroke-linejoin="round"/>')
    elif style == 'fill':
        s.append(f'<path d="{wsec(a + 3, b - 3, 30, 143)}" fill="{v}" stroke="{v}" stroke-width="10" stroke-linejoin="round"/>')
    elif style == 'glow':
        s.append(f'<path d="{wsec(a + 2, b - 2, 28, 146)}" fill="none" stroke="{v}" stroke-width="16" filter="url(#gl{style})"/><path d="{wsec(a + 3, b - 3, 30, 143)}" fill="none" stroke="{v}" stroke-width="3" stroke-linejoin="round"/>')
    elif style == 'white':
        s.append(f'<path d="{wsec(a, b, 22, 150)}" fill="none" stroke="#FFFFFF" stroke-width="4"/>')
    elif style == 'flat':
        s.append(f'<path d="{wsec(a + 3, b - 3, 30, 143)}" fill="none" stroke="{v}" stroke-width="7" stroke-linejoin="round"/>')
    elif style == 'lift':
        s.append(f'<g filter="url(#sh{style})"><path d="{wsec(a + 2, b - 2, 26, 147, dx=-6, dy=-12)}" fill="{GOLD}" stroke="{v}" stroke-width="7" stroke-linejoin="round"/></g>')
    elif style == 'dim':
        s.append(f'<path d="M0 0H300V190H0Z" fill="#0D1530" fill-opacity="0.55"/><g filter="url(#sh{style})"><path d="{wsec(a + 2, b - 2, 26, 147, dx=-6, dy=-12)}" fill="{GOLD}" stroke="{v}" stroke-width="7" stroke-linejoin="round"/></g>')
    elif style == 'badge':
        s.append(f'<path d="{wsec(a, b, 22, 150)}" fill="none" stroke="#0D1530" stroke-width="2"/>')
    bx, by = 150 + 95 * math.cos(math.radians((a + b) / 2)), 170 + 95 * math.sin(math.radians((a + b) / 2))
    if style in ('lift', 'dim'):
        bx -= 6; by -= 12
    big = style == 'badge'
    w, h = (96, 36) if big else (74, 26)
    s.append(f'<rect x="{f(bx - w / 2)}" y="{f(by - h / 2)}" width="{w}" height="{h}" rx="{h / 2}" fill="#0D1530" stroke="{v}" stroke-width="2.5"/><text x="{f(bx)}" y="{f(by + (6 if big else 4.5))}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{17 if big else 13}" font-weight="900" fill="#FFFFFF">CET 5p</text>')
    s.append('</svg>')
    return ''.join(s)


def minibar(style):
    rows = [('EST', -5), ('PST', -8), ('IST', 5.5)]
    W, LW = 340, 40
    span = W - LW - 6
    X = lambda h: LW + h / 24 * span
    s = [f'<svg viewBox="0 0 {W} 130" aria-hidden="true" style="width: 100%; height: auto; display: block"><defs>']
    for code, off in rows:
        st = ''.join(f'<stop offset="{q / 96:.4f}" stop-color="{sky(q / 4 + 5 + off)}"/>' for q in range(97))
        s.append(f'<linearGradient id="mb{style}{code}" gradientUnits="userSpaceOnUse" x1="{X(0)}" y1="0" x2="{X(24)}" y2="0">{st}</linearGradient>')
    s.append('</defs>')
    for i, (code, off) in enumerate(rows):
        y = 10 + i * 38
        s.append(f'<text x="0" y="{y + 20}" font-family="Nunito, sans-serif" font-size="13" font-weight="900" fill="{INK}">{code}</text>')
        if style == 'hour':
            cw = span / 24
            s += [f'<rect x="{f(X(h) + 1.3)}" y="{y}" width="{f(cw - 2.6)}" height="30" rx="5" fill="url(#mb{style}{code})"/>' for h in range(24)]
        elif style == 'half':
            cw = span / 48
            s += [f'<rect x="{f(X(h / 2) + 0.8)}" y="{y}" width="{f(cw - 1.6)}" height="30" rx="3" fill="url(#mb{style}{code})"/>' for h in range(48)]
        elif style == 'bar':
            s.append(f'<rect x="{X(0)}" y="{y}" width="{span}" height="30" rx="15" fill="url(#mb{style}{code})"/>')
            s += [f'<line x1="{f(X(h))}" y1="{y + 22}" x2="{f(X(h))}" y2="{y + 30}" stroke="#0D1530" stroke-opacity="0.5" stroke-width="1.2"/>' for h in range(1, 24)]
        elif style == 'flat':
            cw = span / 24
            s += [f'<rect x="{f(X(h) + 1.3)}" y="{y}" width="{f(cw - 2.6)}" height="30" rx="5" fill="{sky(h + 0.5 + 5 + off)}"/>' for h in range(24)]
    s.append(f'<rect x="{f(X(10) - 1)}" y="4" width="{f(X(10.5) - X(10) + 2)}" height="122" rx="4" fill="none" stroke="#FFFFFF" stroke-width="2"/></svg>')
    return ''.join(s)


def okpill(style):
    if style == 'shrug':
        return f'<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 999px; border: 2px solid #FFFFFF; font-weight: 900; font-size: 17px">{SHRUG}OK</span>'
    if style == 'hollow':
        return f'<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 999px; border: 2px dashed #FFFFFF; font-weight: 900; font-size: 17px; opacity: 0.8">{thumb("up", 22)}OK</span>'
    if style == 'tilde':
        return '<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 999px; border: 2px solid #FFFFFF; font-weight: 900; font-size: 17px"><span style="font-size: 26px; line-height: 1">~</span>OK</span>'
    return '<span style="display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 999px; border: 2px solid #FFFFFF; font-weight: 900; font-size: 17px">OK</span>'


SHRUG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="6.5" r="2.6"/><path d="M12 10.5v9M8.5 20l3.5-3 3.5 3M2.5 7.5l2.5 4h14l2.5-4"/></svg>'


def wire(kind):
    box = 'border-radius: 10px; background: #2A3A6E'
    hi = 'border-radius: 10px; background: #9CC2FF'
    if kind == 'button':
        inner = f'<div style="display: flex; gap: 8px"><div style="flex: 1; height: 28px; {box}"></div><div style="width: 90px; height: 28px; {hi}"></div></div><div style="height: 110px; {box}; border-radius: 50%; width: 110px; margin: 0 auto"></div>'
    elif kind == 'auto':
        inner = f'<div style="height: 28px; {box}"></div><div style="font-size: 12px; font-weight: 800; color: {MUTED}">2nd zone added → switches</div><div style="height: 70px; {hi}"></div><div style="display: flex; gap: 8px"><div style="flex: 1; height: 40px; {box}"></div><div style="width: 60px; height: 40px; {box}; border-radius: 50%"></div></div>'
    elif kind == 'split':
        inner = f'<div style="height: 28px; {box}"></div><div style="display: flex; gap: 8px"><div style="width: 110px; height: 110px; {box}; border-radius: 50%"></div><div style="flex: 1; height: 110px; {hi}"></div></div>'
    else:
        inner = f'<div style="display: flex; gap: 6px; font-size: 12px; font-weight: 900"><span style="padding: 4px 10px; {hi}; color: #0D1530">1 Zones</span><span style="padding: 4px 10px; {box}">2 Line up</span><span style="padding: 4px 10px; {box}">3 Pick</span></div><div style="height: 28px; {box}"></div><div style="height: 80px; {box}; border-radius: 50%; width: 80px; margin: 0 auto"></div><div style="align-self: flex-end; width: 90px; height: 28px; {hi}"></div>'
    return f'<div style="height: 180px; padding: 14px; border-radius: 18px; background: #101B3E; display: flex; flex-direction: column; gap: 10px">{inner}</div>'


def sharecard(kind):
    btn = lambda t, primary=False: f'<span style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 38px; padding: 0 12px; border-radius: 999px; font-weight: 900; font-size: 13px; {"background: #FFFFFF; color: #0D1530" if primary else "border: 2px solid #FFFFFF"}">{t}</span>'
    head = ''
    if kind == 'header':
        head = f'<div style="display: flex; justify-content: flex-end">{btn(SHARE + "Share link")}</div>'
    acts = {'none': btn('Copy summary', True) + btn('Copy .ics'), 'card': btn(SHARE + 'Share link', True) + btn('Copy') + btn('.ics'), 'header': btn('Copy summary', True) + btn('.ics'), 'text': btn('Copy text', True)}[kind]
    return f'<div style="height: 180px; padding: 14px; border-radius: 18px; background: #101B3E; display: flex; flex-direction: column; gap: 10px">{head}<div style="padding: 12px; border-radius: 14px; background: #16224A"><div style="font-weight: 900">10:00 AM EST</div><div style="font-size: 12px; color: {MUTED}">Best for everyone</div></div><div style="display: flex; flex-wrap: wrap; gap: 6px">{acts}</div></div>'


def nightmap(mode, idx):
    ops = {'faint': (0.24, 0.10, 0.10, 0.12), 'off': (0, 0, 0, 0), 'lines': (0, 0, 0, 0), 'strong': (0.42, 0.18, 0.18, 0.26)}[mode]
    mt = dict(MAPD, id=f'N7{idx}', night_op=ops, maxw=300, pad=40, rim_labels=False, lift=0, badge_fs=26)
    if mode == 'lines':
        mt['extras'] = [f'<path d="{G["night4"][0]}" fill="none" stroke="#FFD27A" stroke-width="3" stroke-dasharray="8 6"/>']
    return map4(mt, aria=f'Map with night shading: {mode}.')


QS = [
    ('Q1', 'How should an added zone’s slice stand out?', 'Instead of white: something taken from the slice’s own sky color.', [
        ('A', 'Vivid rim', 'A saturated edge in its own color, rounded corners, faint fill.', wedges('rim'), True),
        ('B', 'Vivid fill', 'The whole slice filled in its own vivid color. Loudest.', wedges('fill'), False),
        ('C', 'Glow', 'A soft halo in its own color around a thin edge.', wedges('glow'), False),
        ('D', 'White rim', 'Round 4–6 style, for comparison.', wedges('white'), False)]),
    ('Q2', 'How much night on the map?', 'Night helps you see who’s in the dark; it also darkens half the map.', [
        ('A', 'Faint', 'Light shading with twilight steps.', nightmap('faint', 0), True),
        ('B', 'Off', 'Sky colors only; the slices already go dark at night.', nightmap('off', 1), False),
        ('C', 'Line only', 'Just the sunrise/sunset line, dashed.', nightmap('lines', 2), False),
        ('D', 'Strong', 'Round 4 level.', nightmap('strong', 3), False)]),
    ('Q3', 'How should the day bars be chunked?', 'You asked for fewer pills; one per hour with the gradient inside.', [
        ('A', 'Hour pills, gradient inside', '24 rounded blocks; colors flow across them.', minibar('hour'), True),
        ('B', 'Half-hour pills', '48 blocks: more precise, busier.', minibar('half'), False),
        ('C', 'One smooth bar', 'Continuous gradient with hour ticks.', minibar('bar'), False),
        ('D', 'Hour pills, flat', 'One color per hour, no gradient.', minibar('flat'), False)]),
    ('Q4', 'What marks an “OK” time?', '“Best” keeps the thumbs up. OK means everyone’s awake but nobody’s at work.', [
        ('A', 'Shrug figure', 'A little stencil-style shrugging person.', f'<div style="height: 120px; display: grid; place-items: center">{okpill("shrug")}</div>', True),
        ('B', 'Dashed thumb', 'A faded, dashed thumbs up.', f'<div style="height: 120px; display: grid; place-items: center">{okpill("hollow")}</div>', False),
        ('C', 'Tilde', 'A “~” for “so-so”.', f'<div style="height: 120px; display: grid; place-items: center">{okpill("tilde")}</div>', False),
        ('D', 'Just the word', 'No icon at all.', f'<div style="height: 120px; display: grid; place-items: center">{okpill("text")}</div>', False)]),
    ('Q5', 'How do you get from adding zones to the timeline?', 'You asked for a clear way from the first screen to the second.', [
        ('A', 'Button + Enter', '“Line them up →”, or Enter in an empty search box.', wire('button'), True),
        ('B', 'Automatic', 'Switches as soon as the 2nd zone is added.', wire('auto'), False),
        ('C', 'Always both', 'Map and timeline side by side from the start.', wire('split'), False),
        ('D', 'Steps', '1 Zones · 2 Line up · 3 Pick, with Next buttons.', wire('steps'), False)]),
    ('Q6', 'Sharing?', 'You said maybe no share link. Downloads and links have trade-offs.', [
        ('A', 'No link', 'Copy summary + calendar invite only.', sharecard('none'), True),
        ('B', 'Link on the result', 'Share link appears only once a time is picked.', sharecard('card'), False),
        ('C', 'Link in the header', 'Always there; shares the zones even before a time.', sharecard('header'), False),
        ('D', 'Copy text only', 'Simplest: one button.', sharecard('text'), False)]),
    ('Q7', 'Picked or selected slice: lift it?', 'When you hover a chip or pick a team, how does its slice react?', [
        ('A', 'Stay flat', 'Vivid rim only; nothing moves.', wedges('flat'), True),
        ('B', 'Lift', 'Pops out with a shadow.', wedges('lift'), False),
        ('C', 'Lift + dim others', 'Everything else fades back.', wedges('dim'), False),
        ('D', 'Bigger badge', 'Only the time label grows.', wedges('badge'), False)]),
]


def board(q, title, sub, opts):
    cards = ''.join(f'''<figure style="margin: 0; flex: 1 1 0; min-width: 0; padding: 16px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column; gap: 12px; {"box-shadow: inset 0 0 0 3px #9CC2FF" if pick else ""}">
<div style="display: flex; align-items: center; gap: 10px"><span style="width: 40px; height: 40px; border-radius: 14px; background: {"#9CC2FF" if pick else c["card2"]}; color: {"#0D1530" if pick else INK}; display: grid; place-items: center; font-weight: 900; font-size: 20px">{L}</span><span style="font-weight: 900; font-size: 18px">{name}</span></div>
{vis}
<figcaption style="font-size: 14px; line-height: 1.45; font-weight: 700; color: {MUTED}">{note}{"<br><b style=\"color: #9CC2FF\">In the prototype now</b>" if pick else ""}</figcaption></figure>''' for L, name, note, vis, pick in opts)
    body = f'''<div style="width: 1440px; height: 560px; box-sizing: border-box; padding: 36px 44px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 20px">
<div style="display: flex; align-items: baseline; gap: 16px"><span style="font-size: 18px; font-weight: 900; color: #9CC2FF">{q}</span><h1 style="margin: 0; font-size: 30px; font-weight: 900">{title}</h1></div>
<p style="margin: -10px 0 0; font-size: 16px; font-weight: 700; color: {MUTED}">{sub}</p>
<div style="display: flex; gap: 18px; align-items: stretch">{cards}</div>
</div>'''
    write(f'{q}.dc.html', page(f'Time Finder — {q} · {title}', 'family=Nunito:wght@600;700;800;900', body, 1440, 560))


for q in QS:
    board(*q)
