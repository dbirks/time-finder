from mapgen import *

OUT = sys.argv[1]
INK, MUTED, BLUE, LIGHT, OCEAN = '#1D3557', '#4A6283', '#3D7BD9', '#EAF3FC', '#D6E7F8'
FONT = 'Nunito, sans-serif'

et = G['slices']['et']
bis = ang((et['l0'] + et['l1']) / 2)
dx, dy = 18 * math.cos(bis), 18 * math.sin(bis)
gmt = G['slices']['gmt']

svg = [svg_open(POLAR_ARIA, maxw=740, pad=10)]
svg.append(f'<defs><filter id="liftE" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#1D3557" flood-opacity="0.28"/></filter>'
           f'<clipPath id="clipE"><path d="{sector(et["l0"], et["l1"], 0, R)}"/></clipPath></defs>')
svg.append(f'<circle cx="{C}" cy="{C}" r="{R + 52}" fill="#FFFFFF"/><circle cx="{C}" cy="{C}" r="{R}" fill="{OCEAN}"/>')
svg.append(grat('#FFFFFF', 1.2, '3 6'))
svg.append(land('#F8FBFF', BLUE, 1.1, BLUE, 0.55))
for k in ('pt', 'ist'):
    s = G['slices'][k]
    svg.append(f'<path d="{sector(s["l0"], s["l1"], 0, R)}" fill="{BLUE}" fill-opacity="0.16"/>')
svg.append(f'<path d="{sector(gmt["l0"], gmt["l1"], 0, R)}" fill="{BLUE}" fill-opacity="0.07" stroke="{BLUE}" stroke-width="2" stroke-dasharray="5 5"/>')
svg.append(night('#1D3166'))
svg.append(gutters('#FFFFFF', 4, r0=30))
svg.append(terminator('#C77A0A', '#5B4FC4', font=FONT))
svg.append(sun_marker('#E39A23'))
svg.append(rim_hours(R + 24, MUTED, FONT, 12, 700, bold_keys=(-8, 5)))
for k in ('pt', 'ist'):
    s = G['slices'][k]
    svg.append(f'<path d="{sector(s["l0"], s["l1"], R + 6, R + 42)}" fill="none" stroke="{INK}" stroke-width="2"/>')
# lifted Eastern slice
svg.append(f'<g transform="translate({f(dx)} {f(dy)})" filter="url(#liftE)">'
           f'<path d="{sector(et["l0"], et["l1"], 0, R)}" fill="{OCEAN}"/>'
           f'<g clip-path="url(#clipE)"><path d="{et["sub"]}" fill="#FFFFFF" stroke="{BLUE}" stroke-width="1.4" stroke-linejoin="round"/>{night("#1D3166")}</g>'
           f'<path d="{sector(et["l0"], et["l1"], 0, R)}" fill="none" stroke="{INK}" stroke-width="2.5" stroke-linejoin="round"/>'
           f'<path d="{sector(et["l0"], et["l1"], R + 4, R + 44)}" fill="{INK}"/>')
lx, ly = pt(-75, R + 24)
svg.append(f'<text x="{f(lx)}" y="{f(ly + 5)}" text-anchor="middle" font-family="{FONT}" font-size="14" font-weight="900" fill="#FFFFFF">10a</text></g>')
svg.append(f'<g transform="translate({f(dx)} {f(dy)})">{pin("ny", "NY 10:00a", "#23A08F", side=-1, pill=INK)}</g>')
svg.append(pin('la', 'LA 7:00a', '#EBA23A', side=-1, pill=INK))
svg.append(pin('kol', 'Kolkata 8:30p', '#EBA23A', side=1, pill=INK))
x, y = G['cities']['lon']['xy']
svg.append(f'<g><circle cx="{x}" cy="{y}" r="9" fill="#FFFFFF" stroke="{BLUE}" stroke-width="2.5" stroke-dasharray="3 3"/><text x="{x + 14}" y="{y + 18}" font-family="{FONT}" font-size="12.5" font-weight="800" fill="{BLUE}" stroke="#FFFFFF" stroke-width="4" paint-order="stroke">London?</text></g>')
svg.append(f'<circle cx="{C}" cy="{C}" r="4" fill="{INK}"/><text x="{C + 8}" y="{C - 8}" font-family="{FONT}" font-size="11" font-weight="800" fill="{INK}">N</text>')
svg.append('</svg>')
MAP = ''.join(svg)

def team(dot, name, city, zone, local, state_txt, state_bg, state_ink, day_icon, day_txt, sel=False, badge=''):
    ring = f'box-shadow: 0 0 0 3px {INK}, 0 6px 0 #C9DDF3' if sel else 'box-shadow: 0 4px 0 #D4E4F5'
    return f'''<div style="display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 26px; background: #FFFFFF; {ring}">
<div style="width: 44px; height: 44px; border-radius: 16px; background: {dot}; flex: none; display: grid; place-items: center; color: #FFFFFF">{day_icon}</div>
<div style="flex: 1; min-width: 0"><div style="font-weight: 800; font-size: 15px">{name} <span style="font-weight: 700; color: {MUTED}">· {city}</span>{badge}</div><div style="font-size: 13px; color: {MUTED}">{zone}</div><div style="font-size: 13px; font-weight: 700; color: #33496B">{day_txt}</div></div>
<div style="text-align: right; flex: none"><div style="font-weight: 900; font-size: 20px">{local}</div><span style="display: inline-block; margin-top: 2px; padding: 2px 10px; border-radius: 999px; background: {state_bg}; color: {state_ink}; font-size: 12px; font-weight: 800">{state_txt}</span></div>
</div>'''

teams = (team('#EBA23A', 'Pacific', 'Los Angeles', 'PST · UTC−8 · Mon 7 Dec', '7:00 AM', 'Stretch', '#FCEBCF', '#6B4209', SUNI, 'Just after sunrise')
         + team('#23A08F', 'Eastern', 'New York', 'EST · UTC−5 · Mon 7 Dec', '10:00 AM', 'Preferred', '#D5F0EC', '#155E54', SUNI, 'Morning daylight', True, f' <span style="margin-left: 4px; padding: 1px 8px; border-radius: 999px; background: {INK}; color: #FFFFFF; font-size: 11px">Best fit</span>')
         + team('#5B4FC4', 'India', 'Kolkata', 'IST · UTC+5:30 · Mon 7 Dec', '8:30 PM', 'Stretch', '#FCEBCF', '#6B4209', MOONI, 'After sunset'))

def opt(city, where, zone, now, active=False):
    bg = f'background: {LIGHT}' if active else 'background: transparent'
    return f'<li role="option" aria-selected="{"true" if active else "false"}" style="display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 16px; {bg}"><span style="flex: 1; min-width: 0"><span style="display: block; font-weight: 800; font-size: 15px">{city}</span><span style="display: block; font-size: 12px; color: {MUTED}">{where} · {zone}</span></span><span style="font-weight: 800; font-size: 14px">{now}</span></li>'

legend = ''.join(f'<span style="display: flex; align-items: center; gap: 6px">{sw}{t}</span>' for sw, t in [
    (f'<span style="width: 18px; height: 0; border-top: 3px dashed #C77A0A"></span>', 'Sunrise'),
    (f'<span style="width: 18px; height: 0; border-top: 3px dashed #5B4FC4"></span>', 'Sunset'),
    (f'<span style="width: 16px; height: 12px; border-radius: 4px; background: #1D3166; opacity: 0.45"></span>', 'Night, darker past twilight'),
    (f'<span style="width: 16px; height: 12px; border-radius: 4px; background: rgba(61,123,217,0.25)"></span>', 'Team zone')])

body = f'''<div style="min-height: 1120px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {LIGHT}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 20px">{blob_logo()}Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 4px; padding: 5px; border-radius: 999px; background: #FFFFFF; box-shadow: 0 4px 0 #D4E4F5; margin-left: auto">{nav()}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch to dark theme" style="width: 48px; height: 48px; border: 0; border-radius: 18px; background: #FFFFFF; box-shadow: 0 4px 0 #D4E4F5; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 48px; height: 48px; border: 0; border-radius: 18px; background: #FFFFFF; box-shadow: 0 4px 0 #D4E4F5; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<main style="display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start">
<section aria-label="Polar view" style="flex: 999 1 620px; min-width: 0; box-sizing: border-box; padding: 22px; border-radius: 40px; background: #FFFFFF; box-shadow: 0 6px 0 #D4E4F5; display: flex; flex-direction: column; gap: 14px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px"><h1 style="margin: 0; font-size: 24px; font-weight: 900">Mon 7 Dec · 10:00 AM ET</h1><span style="font-size: 14px; color: {MUTED}">3:00 PM UTC · slices are nominal hours, not legal borders</span></div>
{MAP}
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 18px; font-size: 13px; font-weight: 700; color: #33496B">{legend}</div>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 24px; background: {LIGHT}">
<label for="tfe-slider" style="font-size: 14px; font-weight: 800">Meeting start</label>
<input id="tfe-slider" type="range" min="0" max="1425" step="15" value="600" style="flex: 1; min-width: 180px; accent-color: {INK}">
<label for="tfe-time" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Start time, Eastern</label>
<input id="tfe-time" type="time" value="10:00" style="min-height: 44px; padding: 0 12px; border: 0; border-radius: 16px; background: #FFFFFF; box-shadow: 0 3px 0 #D4E4F5; font: inherit; font-weight: 900; color: {INK}">
</div>
</section>
<aside style="flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 16px">
<div style="position: relative">
<label for="tfe-add" style="display: block; font-size: 14px; font-weight: 800; margin: 0 0 8px 6px">Add a place or time zone</label>
<div style="display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 0 18px; border-radius: 22px; background: #FFFFFF; box-shadow: 0 0 0 3px {BLUE}; color: {MUTED}">{SEARCH}<input id="tfe-add" value="Lon" role="combobox" aria-expanded="true" aria-controls="tfe-list" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 17px; font-weight: 800; color: {INK}"></div>
<ul id="tfe-list" role="listbox" aria-label="Matching places" style="list-style: none; margin: 8px 0 0; padding: 8px; border-radius: 24px; background: #FFFFFF; box-shadow: 0 8px 24px rgba(29,53,87,0.14); display: flex; flex-direction: column; gap: 2px">
{opt("London", "United Kingdom", "Europe/London", "3:00 PM", True)}{opt("London", "Ontario, Canada", "America/Toronto", "10:00 AM")}{opt("Londrina", "Paraná, Brazil", "America/Sao_Paulo", "12:00 PM")}
</ul>
<p style="margin: 8px 6px 0; font-size: 12px; color: {MUTED}">The highlighted match is previewed on the map with a dashed pin and slice.</p>
</div>
<div style="display: flex; align-items: center; justify-content: space-between; padding: 0 6px"><h2 style="margin: 0; font-size: 17px; font-weight: 900">Your teams · 3</h2><button style="min-height: 36px; padding: 0 14px; border: 0; border-radius: 999px; background: transparent; color: {MUTED}; font-weight: 800; font-size: 13px; text-decoration: underline">Clear example</button></div>
{teams}
<div style="padding: 18px 20px; border-radius: 28px; background: {INK}; color: #FFFFFF; display: flex; flex-direction: column; gap: 8px">
<span style="align-self: flex-start; padding: 3px 12px; border-radius: 999px; background: #FCEBCF; color: #6B4209; font-size: 12px; font-weight: 900">No common preferred time</span>
<div style="font-size: 18px; font-weight: 900; line-height: 1.3">10:00–10:15 AM ET is acceptable to everyone</div>
<div style="font-size: 13px; line-height: 1.5; color: #C9D8EC">Tied with 10:15. Pacific and India are each 15 min outside preferred hours. Based on schedules, not calendars.</div>
<div style="display: flex; gap: 8px; margin-top: 4px"><button style="flex: 1; min-height: 44px; border: 0; border-radius: 999px; background: #FFFFFF; color: {INK}; font-weight: 900; font-size: 14px">Copy summary</button><button style="flex: 1; min-height: 44px; border: 2px solid #FFFFFF; border-radius: 999px; background: transparent; color: #FFFFFF; font-weight: 900; font-size: 14px">Export .ics</button></div>
</div>
</aside>
</main>
</div>'''

write('PolarLift.dc.html', page('Time Finder — E · Polar mochi lift', 'family=Nunito:wght@600;700;800;900', body, 1440, 1120))
