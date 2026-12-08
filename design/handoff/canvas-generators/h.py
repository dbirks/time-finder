from mapgen import *

OUT = sys.argv[1]
INK, MUTED, BLUE, PAPER, PAPER2 = '#17345F', '#3F5F8C', '#3D7BD9', '#E7F0FA', '#F5F9FE'
MONO = "'DM Mono', monospace"
STEN = "'Saira Stencil One', sans-serif"

def proj(lat, lon):
    return pt(lon, (90 - lat) / 150 * R)

svg = [svg_open(POLAR_ARIA + ' Drawn as line work; night is hatched.', maxw=760, pad=30)]
svg.append('<defs>'
           f'<pattern id="hatchH" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="{BLUE}" stroke-width="1.3" stroke-opacity="0.55"/></pattern>'
           f'<pattern id="hatchH2" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="5" stroke="{INK}" stroke-width="1" stroke-opacity="0.35"/></pattern>'
           f'<pattern id="teamH" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="{BLUE}" fill-opacity="0.55"/></pattern>'
           '</defs>')
svg.append(f'<circle cx="{C}" cy="{C}" r="{R + 30}" fill="{PAPER2}" stroke="{BLUE}" stroke-width="1" stroke-dasharray="2 4"/>')
svg.append(f'<circle cx="{C}" cy="{C}" r="{R}" fill="#E4EEFA" stroke="{BLUE}" stroke-width="2.2"/>')
svg.append(grat(BLUE, 0.8, '1 5'))
for k in ('pt', 'ist'):
    s = G['slices'][k]
    svg.append(f'<path d="{sector(s["l0"], s["l1"], 0, R)}" fill="url(#teamH)"/>')
svg.append(land('#FFFFFF', BLUE, 1.4, BLUE, 0.7, bdash='3 2'))
svg.append(f'<path d="{G["night"][0]}" fill="url(#hatchH)"/>')
svg.append(f'<path d="{G["night"][3]}" fill="url(#hatchH2)"/>')
svg.append(''.join(f'<path d="{G["night"][i]}" fill="none" stroke="{INK}" stroke-width="1.1" stroke-dasharray="1 4" stroke-linecap="round"/>' for i in (1, 2)))
svg.append(gutters(BLUE, 4, r0=40))
svg.append(gutters(PAPER2, 1.8, r0=40))
cet = (7.5, 22.5)
svg.append(f'<path d="{sector(cet[0], cet[1], 0, R)}" fill="none" stroke="{INK}" stroke-width="2" stroke-dasharray="6 5"/>')
for k in ('pt', 'ist', 'et'):
    s = G['slices'][k]
    sw = 3.2 if k == 'et' else 2
    svg.append(f'<path d="{sector(s["l0"], s["l1"], 0, R + 30)}" fill="none" stroke="{INK}" stroke-width="{sw}" stroke-linejoin="miter"/>')
svg.append(terminator('#B86B00', '#4B3FB0', w=2.2, dash='10 4 2 4', font=MONO, halo=PAPER2))
# rim ticks + labels
for z in G['zones']:
    a, b = pt(15 * z['k'] - 7.5, R), pt(15 * z['k'] - 7.5, R + 8)
    svg.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="{BLUE}" stroke-width="1.4"/>')
svg.append(rim_hours(R + 18, INK, MONO, 12, 500, bold_keys=(-8, -5, 5)))
# sun as outline
sl, sb = G['sub']
sx, sy = proj(sb, sl)
svg.append(f'<g aria-hidden="true" fill="none" stroke="#B86B00" stroke-width="2"><circle cx="{f(sx)}" cy="{f(sy)}" r="8"/>'
           + ''.join(f'<path d="M{f(sx + 12 * math.cos(math.radians(a)))} {f(sy + 12 * math.sin(math.radians(a)))}L{f(sx + 17 * math.cos(math.radians(a)))} {f(sy + 17 * math.sin(math.radians(a)))}" stroke-linecap="round"/>' for a in range(0, 360, 45)) + '</g>')

def target(x, y, label, side=1, dashed=False):
    w = 14 + len(label) * 7.8
    bx = x + 16 if side > 0 else x - 16 - w
    d = ' stroke-dasharray="3 3"' if dashed else ''
    return (f'<g><circle cx="{f(x)}" cy="{f(y)}" r="9" fill="{PAPER2}" stroke="{INK}" stroke-width="2"{d}/><circle cx="{f(x)}" cy="{f(y)}" r="2.5" fill="{INK}"/>'
            f'<path d="M{f(x - 14)} {f(y)}h6M{f(x + 8)} {f(y)}h6M{f(x)} {f(y - 14)}v6M{f(x)} {f(y + 8)}v6" stroke="{INK}" stroke-width="1.6"/>'
            f'<rect x="{f(bx)}" y="{f(y - 12)}" width="{f(w)}" height="24" fill="{PAPER2}" stroke="{INK}" stroke-width="1.4"{d}/>'
            f'<text x="{f(bx + w / 2)}" y="{f(y + 4.5)}" text-anchor="middle" font-family="{MONO}" font-size="12.5" font-weight="500" fill="{INK}">{label}</text></g>')

for key, lab, side in [('la', 'LA 07:00', -1), ('ny', 'NY 10:00', -1), ('kol', 'KOL 20:30', 1)]:
    x, y = G['cities'][key]['xy']
    svg.append(target(x, y, lab, side))
bx, by = proj(52.52, 13.40)
svg.append(target(bx, by, 'BER 16:00?', 1, dashed=True))
svg.append(f'<circle cx="{C}" cy="{C}" r="5" fill="none" stroke="{INK}" stroke-width="2"/><path d="M{C - 10} {C}h20M{C} {C - 10}v20" stroke="{INK}" stroke-width="1.2"/>')
svg.append('</svg>')
MAP = ''.join(svg)

BOX = f'border: 1.5px solid {INK}; background: {PAPER2}'

def row(n, name, city, zone, local, state_txt, day, sel=False):
    sty = f'border: 3px solid {INK}; background: #FFFFFF' if sel else f'border: 1.5px dashed {BLUE}; background: {PAPER2}'
    return f'''<div style="display: grid; grid-template-columns: 44px 1fr auto; gap: 4px 12px; align-items: center; padding: 12px 14px; border-radius: 14px; {sty}">
<span style="grid-row: span 2; font-family: {STEN}; font-size: 28px; color: {BLUE}">{n}</span>
<span style="font-weight: 800; font-size: 15px">{name} <span style="font-weight: 600; color: {MUTED}">/ {city}</span></span>
<span style="font-family: {MONO}; font-size: 20px; text-align: right">{local}</span>
<span style="font-family: {MONO}; font-size: 12px; color: {MUTED}">{zone} · {day}</span>
<span style="font-family: {MONO}; font-size: 12px; text-align: right; color: {INK}">{state_txt}</span>
</div>'''

rows = (row('01', 'Pacific', 'Los Angeles', 'UTC−08:00', '07:00', 'STRETCH 15', 'sun up 06:45')
        + row('02', 'Eastern', 'New York', 'UTC−05:00', '10:00', 'PREFERRED 15 · BEST FIT', 'daylight', True)
        + row('03', 'India', 'Kolkata', 'UTC+05:30', '20:30', 'STRETCH 15', 'dark since 16:52'))

legend = ''.join(f'<span style="display: flex; align-items: center; gap: 6px">{s}{t}</span>' for s, t in [
    (f'<svg width="22" height="14" aria-hidden="true"><rect width="22" height="14" fill="url(#lgH)"/><defs><pattern id="lgH" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="{BLUE}" stroke-width="1.4"/></pattern></defs></svg>', 'Night'),
    (f'<span style="width: 22px; border-top: 2px dotted {INK}"></span>', 'Twilight steps'),
    (f'<span style="width: 22px; border-top: 2.5px dashed #B86B00"></span>', 'Sunrise line'),
    (f'<span style="width: 22px; border-top: 2.5px dashed #4B3FB0"></span>', 'Sunset line'),
    (f'<svg width="22" height="14" aria-hidden="true"><rect width="22" height="14" fill="url(#lgT)" stroke="{INK}"/><defs><pattern id="lgT" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1" fill="{BLUE}"/></pattern></defs></svg>', 'Team zone')])

body = f'''<div style="min-height: 1120px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {PAPER}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px; padding-bottom: 14px; border-bottom: 2px solid {INK}">
<div style="font-family: {STEN}; font-size: 30px; letter-spacing: 0.04em; color: {INK}">TIME FINDER</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 6px; margin-left: auto">{nav(on=f"background: {INK}; color: #FFFFFF; border: 1.5px solid {INK}", off=f"background: transparent; color: {INK}; border: 1.5px dashed {BLUE}", radius=12)}</nav>
<div style="display: flex; gap: 6px"><button aria-label="Switch to dark theme" style="width: 46px; height: 46px; border-radius: 12px; {BOX}; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 46px; height: 46px; border-radius: 12px; {BOX}; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<main style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<section aria-label="Polar view" style="flex: 999 1 620px; min-width: 0; box-sizing: border-box; padding: 20px; border-radius: 22px; {BOX}; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 12px; font-family: {MONO}; font-size: 13px; color: {MUTED}"><span style="font-family: {STEN}; font-size: 24px; color: {INK}">MON 07 DEC · 15:00 UTC</span><span>ref ET 10:00 · 15 min · projection: azimuthal equidistant, N pole</span></div>
{MAP}
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; font-family: {MONO}; font-size: 12px; color: {INK}">{legend}</div>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 14px; border: 1.5px dashed {BLUE}">
<label for="tfh-slider" style="font-family: {MONO}; font-size: 13px">START</label>
<input id="tfh-slider" type="range" min="0" max="1425" step="15" value="600" style="flex: 1; min-width: 180px; accent-color: {INK}">
<label for="tfh-time" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Start time, Eastern</label>
<input id="tfh-time" type="time" value="10:00" style="min-height: 44px; padding: 0 10px; border-radius: 10px; {BOX}; font-family: {MONO}; font-size: 15px; color: {INK}">
</div>
</section>
<aside style="flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 12px">
<label for="tfh-add" style="font-family: {STEN}; font-size: 20px">ADD A PLACE</label>
<div style="display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 0 16px; border-radius: 14px; border: 3px solid {INK}; background: #FFFFFF; color: {MUTED}">{SEARCH}<input id="tfh-add" value="Berl" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-family: {MONO}; font-size: 17px; color: {INK}"></div>
<button style="display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 0 14px; border-radius: 14px; border: 1.5px dashed {INK}; background: {PAPER2}; text-align: left; font-family: {MONO}; font-size: 13px; color: {INK}"><span style="font-family: {STEN}; font-size: 22px; color: {BLUE}">+</span><span style="flex: 1">Berlin, Germany · Europe/Berlin</span><span>16:00 · Enter</span></button>
<div style="display: flex; align-items: center; justify-content: space-between; margin-top: 8px"><h2 style="margin: 0; font-family: {STEN}; font-size: 20px; font-weight: 400">TEAMS</h2><span style="font-family: {MONO}; font-size: 12px; color: {MUTED}">example · <button style="border: 0; background: none; padding: 0; font: inherit; color: {INK}; text-decoration: underline">clear</button></span></div>
{rows}
<div style="margin-top: 6px; padding: 16px; border-radius: 14px; border: 3px solid {INK}; background: #FFFFFF; display: flex; flex-direction: column; gap: 8px">
<div style="font-family: {MONO}; font-size: 12px; color: #8A4F00">NO COMMON PREFERRED TIME</div>
<div style="font-size: 17px; font-weight: 800">10:00–10:15 ET is acceptable to all three</div>
<div style="font-size: 13px; line-height: 1.5; color: {MUTED}">Only 10:00–10:30 works. 10:00 and 10:15 tie on fit. Pacific and India each 15 min outside preferred. Schedules, not calendars.</div>
<div style="display: flex; gap: 0"><button style="flex: 1; min-height: 44px; border-radius: 10px 0 0 10px; border: 1.5px solid {INK}; background: {INK}; color: #FFFFFF; font-family: {MONO}; font-size: 13px">COPY</button><button style="flex: 1; min-height: 44px; border: 1.5px solid {INK}; border-left: 0; background: #FFFFFF; font-family: {MONO}; font-size: 13px">.ICS</button><button style="flex: 1; min-height: 44px; border-radius: 0 10px 10px 0; border: 1.5px solid {INK}; border-left: 0; background: #FFFFFF; font-family: {MONO}; font-size: 13px">SHARE</button></div>
</div>
</aside>
</main>
</div>'''

write('PolarStencil.dc.html', page('Time Finder — H · Stencil blueprint', 'family=Nunito:wght@600;700;800&amp;family=DM+Mono:wght@400;500&amp;family=Saira+Stencil+One', body, 1440, 1120))
