from mapgen import *

OUT = sys.argv[1]
INK, MUTED, BLUE, LIGHT, OCEAN = '#1D3557', '#4A6283', '#3D7BD9', '#E3EEFA', '#D3E5F7'
FONT = 'Nunito, sans-serif'
TAB = {'pref': ('#17806F', '#FFFFFF'), 'stretch': ('#F2B95A', INK)}

svg = [svg_open(POLAR_ARIA + ' Each team slice is pulled out of the pie with a tab showing its local time.', maxw=760, pad=60)]
svg.append('<defs><filter id="liftG" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#1D3557" flood-opacity="0.25"/></filter>')
for k in ('pt', 'et', 'ist'):
    s = G['slices'][k]
    svg.append(f'<clipPath id="clipG{k}"><path d="{sector(s["l0"], s["l1"], 0, R)}"/></clipPath>')
svg.append('</defs>')
svg.append(f'<circle cx="{C}" cy="{C}" r="{R}" fill="{OCEAN}"/>')
svg.append(grat('#FFFFFF', 1, '2 6'))
svg.append(land('#F4F8FD', '#7FA8E3', 0.9, '#7FA8E3', 0.45))
svg.append(night('#1D3166', (0.09, 0.08, 0.08, 0.10)))
svg.append(gutters(LIGHT, 7, r0=26))
svg.append(f'<circle cx="{C}" cy="{C}" r="28" fill="{LIGHT}"/>')
svg.append(terminator('#C77A0A', '#5B4FC4', font=FONT, halo=LIGHT))
svg.append(sun_marker('#E39A23'))
svg.append(rim_hours(R + 22, MUTED, FONT, 12, 700, only=[k for k in range(-11, 13) if k not in (-8, -5, 5)]))

lifted = [('pt', 'la', '7:00a', 'Stretch', 'stretch', -8 * 15, 'LA'), ('ist', 'kol', '8:30p', 'Stretch', 'stretch', 82.5, 'Kolkata'), ('et', 'ny', '10:00a', 'Preferred', 'pref', -75, 'NY')]
for key, city, t, word, st, mid, short in lifted:
    s = G['slices'][key]
    a = ang((s['l0'] + s['l1']) / 2)
    dist = 30 if key == 'et' else 22
    dx, dy = dist * math.cos(a), dist * math.sin(a)
    sel = key == 'et'
    bg, fg = TAB[st]
    tx, ty = pt(mid, R + 33)
    wx, wy = pt(mid, R + 52)
    svg.append(f'<g transform="translate({f(dx)} {f(dy)})" filter="url(#liftG)">'
               f'<path d="{sector(s["l0"], s["l1"], 0, R)}" fill="{OCEAN}"/>'
               f'<g clip-path="url(#clipG{key})"><path d="{s["sub"]}" fill="#FFFFFF" stroke="{BLUE}" stroke-width="1.4" stroke-linejoin="round"/>{night("#1D3166", (0.09, 0.08, 0.08, 0.10))}</g>'
               f'<path d="{sector(s["l0"], s["l1"], R + 2, R + 66)}" fill="{bg}"/>'
               f'<path d="{sector(s["l0"], s["l1"], 0, R + 66)}" fill="none" stroke="{INK if sel else BLUE}" stroke-width="{3 if sel else 2}" stroke-linejoin="round"/>'
               f'<text x="{f(tx)}" y="{f(ty + 5)}" text-anchor="middle" font-family="{FONT}" font-size="16" font-weight="900" fill="{fg}">{t}</text>'
               '</g>')
    x, y = G['cities'][city]['xy']
    svg.append(f'<g transform="translate({f(dx)} {f(dy)})"><circle cx="{x}" cy="{y}" r="7" fill="{bg}" stroke="#FFFFFF" stroke-width="2.5"/></g>')
svg.append('</svg>')
MAP = ''.join(svg)


def card(color, glyph, name, city, zone, local, daytxt, chip, sel=False):
    ring = f'box-shadow: 0 0 0 3px {INK}, 0 8px 18px rgba(29,53,87,0.16)' if sel else 'box-shadow: 0 6px 14px rgba(29,53,87,0.10)'
    wedge = f'<svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true"><path d="M23 40 L8 9 A34 34 0 0 1 38 9 Z" fill="{color}" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/></svg>'
    return f'''<button style="display: flex; align-items: center; gap: 14px; width: 100%; padding: 14px 16px; border: 0; border-radius: 28px; background: #FFFFFF; text-align: left; {ring}"{" aria-pressed=\"true\"" if sel else ""}>
{wedge}
<span style="flex: 1; min-width: 0"><span style="display: block; font-weight: 900; font-size: 16px">{name} <span style="font-weight: 700; color: {MUTED}">{city}</span></span><span style="display: block; font-size: 12px; color: {MUTED}">{zone}</span><span style="display: flex; align-items: center; gap: 6px; margin-top: 3px; font-size: 13px; font-weight: 700; color: #33496B">{glyph}{daytxt}</span></span>
<span style="text-align: right"><span style="display: block; font-weight: 900; font-size: 22px">{local}</span><span style="display: block; font-size: 12px; font-weight: 800; color: #33496B">{chip}</span></span>
</button>'''

cards = (card('#17806F', SUNI, 'Eastern', 'New York', 'EST · UTC−5 · Mon 7 Dec', '10:00 AM', 'Daylight, mid-morning', 'Preferred · best fit', True)
         + card('#F2B95A', SUNI, 'Pacific', 'Los Angeles', 'PST · UTC−8 · Mon 7 Dec', '7:00 AM', 'Sun up 15 min ago', 'Stretch 15 min')
         + card('#F2B95A', MOONI, 'India', 'Kolkata', 'IST · UTC+5:30 · Mon 7 Dec', '8:30 PM', 'Dark since 4:52 PM', 'Stretch 15 min'))

chips = ''.join(f'<button style="min-height: 40px; padding: 0 14px; border: 2px solid #C5D9F1; border-radius: 999px; background: #FFFFFF; font-weight: 800; font-size: 13px; color: {INK}">+ {c}</button>' for c in ['London', 'Berlin', 'Tokyo', 'São Paulo'])

body = f'''<div style="min-height: 1120px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {LIGHT}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 20px">{blob_logo()}Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 4px; padding: 5px; border-radius: 999px; background: #FFFFFF; margin-left: auto">{nav()}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch to dark theme" style="width: 48px; height: 48px; border: 0; border-radius: 999px; background: #FFFFFF; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 48px; height: 48px; border: 0; border-radius: 999px; background: #FFFFFF; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<main style="display: flex; flex-wrap: wrap; gap: 26px; align-items: flex-start">
<section aria-label="Polar view" style="flex: 999 1 620px; min-width: 0; display: flex; flex-direction: column; gap: 10px; align-items: center">
<div style="align-self: stretch; display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px"><h1 style="margin: 0; font-size: 26px; font-weight: 900">10:00 AM in New York</h1><span style="font-size: 15px; color: {MUTED}">Mon 7 Dec · 15 min · tap a slice to lift or drop it</span></div>
{MAP}
<div style="align-self: stretch; display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 12px 18px; border-radius: 999px; background: #FFFFFF">
<label for="tfg-slider" style="font-size: 14px; font-weight: 800">Start</label>
<input id="tfg-slider" type="range" min="0" max="1425" step="15" value="600" style="flex: 1; min-width: 180px; accent-color: {INK}">
<label for="tfg-time" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Start time, Eastern</label>
<input id="tfg-time" type="time" value="10:00" style="min-height: 44px; padding: 0 12px; border: 2px solid #C5D9F1; border-radius: 999px; background: #FFFFFF; font: inherit; font-weight: 900; color: {INK}">
</div>
</section>
<aside style="flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
<div style="padding: 18px; border-radius: 32px; background: #FFFFFF; display: flex; flex-direction: column; gap: 12px">
<label for="tfg-add" style="font-size: 15px; font-weight: 900">Who's in the meeting?</label>
<div style="display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 0 18px; border-radius: 999px; background: {LIGHT}; color: {MUTED}">{SEARCH}<input id="tfg-add" placeholder="Type a city or time zone" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 16px; font-weight: 700; color: {INK}"></div>
<div style="display: flex; flex-wrap: wrap; gap: 8px">{chips}</div>
</div>
<div style="display: flex; align-items: center; justify-content: space-between; padding: 0 6px"><h2 style="margin: 0; font-size: 17px; font-weight: 900">Pulled out · 3 teams</h2><span style="font-size: 13px; font-weight: 700; color: {MUTED}">Example data</span></div>
{cards}
<div style="padding: 16px 20px; border-radius: 28px; background: #FCEBCF; color: #4A2E05; display: flex; flex-direction: column; gap: 6px">
<div style="font-size: 16px; font-weight: 900">No time is inside everyone's work hours</div>
<div style="font-size: 13px; line-height: 1.5">10:00–10:30 AM ET is the only stretch all three can accept. 10:00 and 10:15 tie; the earlier is shown. Schedules only, not calendars.</div>
<div style="display: flex; gap: 8px; margin-top: 4px"><button style="flex: 1; min-height: 44px; border: 0; border-radius: 999px; background: {INK}; color: #FFFFFF; font-weight: 900; font-size: 14px">Copy summary</button><button style="flex: 1; min-height: 44px; border: 2px solid {INK}; border-radius: 999px; background: transparent; color: {INK}; font-weight: 900; font-size: 14px">Export .ics</button></div>
</div>
</aside>
</main>
</div>'''

write('PolarPie.dc.html', page('Time Finder — G · Popped pie', 'family=Nunito:wght@600;700;800;900', body, 1440, 1120))
