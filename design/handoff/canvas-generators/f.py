from mapgen import *

OUT = sys.argv[1]
INK, MUTED, BLUE, LIGHT, OCEAN = '#1D3557', '#4A6283', '#3D7BD9', '#E6F0FB', '#DCEBFA'
FONT = 'Nunito, sans-serif'
COL = {'pref': '#17806F', 'stretch': '#F2B95A', 'rest': '#C6D4E6'}
TXT = {'pref': '#FFFFFF', 'stretch': INK, 'rest': INK}

svg = [svg_open(POLAR_ARIA + ' The outer rim colors each slice by the local hour: work, morning or evening stretch, or night.', maxw=760, pad=56)]
svg.append(f'<circle cx="{C}" cy="{C}" r="{R + 104}" fill="#FFFFFF"/><circle cx="{C}" cy="{C}" r="{R}" fill="{OCEAN}"/>')
svg.append(grat('#FFFFFF', 1.2, '3 6'))
svg.append(land('#FFFFFF', BLUE, 1.0, BLUE, 0.5))
svg.append(night('#1D3166', (0.10, 0.09, 0.09, 0.12)))
svg.append(gutters('#FFFFFF', 1.6, r0=70))
for k in ('pt', 'et', 'ist'):
    s = G['slices'][k]
    svg.append(f'<path d="{sector(s["l0"], s["l1"], 0, R)}" fill="{BLUE}" fill-opacity="0.13" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/>')
svg.append(terminator('#C77A0A', '#5B4FC4', font=FONT, labels=False))
svg.append(sun_marker('#E39A23'))
# bezel
for z in G['zones']:
    st = state(z['local'])
    svg.append(f'<path d="{sector(z["l0"] + 0.9, z["l1"] - 0.9, R + 12, R + 52)}" fill="{COL[st]}" stroke="{COL[st]}" stroke-width="5" stroke-linejoin="round"/>')
    x, y = pt(15 * z['k'], R + 32)
    svg.append(f'<text x="{f(x)}" y="{f(y + 4.5)}" text-anchor="middle" font-family="{FONT}" font-size="13" font-weight="900" fill="{TXT[st]}">{local_label(z["local"])}</text>')
for k in ('pt', 'et', 'ist'):
    s = G['slices'][k]
    svg.append(f'<path d="{sector(s["l0"] + 0.4, s["l1"] - 0.4, R + 8, R + 56)}" fill="none" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>')
# sun and moon on the plate, words for the parts of the day
sx, sy = pt(G['sub'][0], R + 78)
mx, my = pt(G['anti'][0], R + 78)
svg.append(f'<g aria-hidden="true"><circle cx="{f(sx)}" cy="{f(sy)}" r="12" fill="#E39A23"/>'
           + ''.join(f'<path d="M{f(sx + 16 * math.cos(math.radians(a)))} {f(sy + 16 * math.sin(math.radians(a)))}L{f(sx + 21 * math.cos(math.radians(a)))} {f(sy + 21 * math.sin(math.radians(a)))}" stroke="#E39A23" stroke-width="3" stroke-linecap="round"/>' for a in range(0, 360, 45))
           + f'<circle cx="{f(mx)}" cy="{f(my)}" r="12" fill="#5B4FC4"/><circle cx="{f(mx + 6)}" cy="{f(my - 5)}" r="10" fill="#FFFFFF"/></g>')
for lon, word in [(-112, 'Morning'), (-5, 'Work hours'), (52, 'Evening'), (165, 'Night')]:
    x, y = pt(lon, R + 80)
    svg.append(f'<text x="{f(x)}" y="{f(y + 5)}" text-anchor="middle" font-family="{FONT}" font-size="15" font-weight="900" fill="{MUTED}">{word}</text>')
svg.append(pin('la', 'LA', '#EBA23A', side=-1, pill=INK))
svg.append(pin('ny', 'NY', '#17806F', side=-1, pill=INK))
svg.append(pin('kol', 'Kolkata', '#EBA23A', side=1, pill=INK))
svg.append(f'<circle cx="{C}" cy="{C}" r="4" fill="{INK}"/>')
svg.append('</svg>')
MAP = ''.join(svg)


def strip(rise, set_, meet, pref=(9, 17), stretch=((7, 9), (17, 21))):
    X = lambda h: f(8 + h / 24 * 284)
    s = [f'<svg viewBox="0 0 300 46" aria-hidden="true" style="width: 100%; height: auto; display: block">']
    s.append(f'<rect x="8" y="4" width="284" height="14" rx="7" fill="{COL["rest"]}"/>')
    for a, b in stretch:
        s.append(f'<rect x="{X(a)}" y="4" width="{f(284 * (b - a) / 24)}" height="14" fill="{COL["stretch"]}"/>')
    s.append(f'<rect x="{X(pref[0])}" y="4" width="{f(284 * (pref[1] - pref[0]) / 24)}" height="14" fill="{COL["pref"]}"/>')
    s.append(f'<rect x="8" y="22" width="284" height="8" rx="4" fill="#2A3F6E"/><rect x="{X(rise)}" y="22" width="{f(284 * (set_ - rise) / 24)}" height="8" rx="4" fill="#F7D27A"/>')
    s.append(f'<rect x="{f(float(X(meet)) - 2)}" y="0" width="5" height="34" rx="2.5" fill="{INK}" stroke="#FFFFFF" stroke-width="1.5"/>')
    for h in (0, 6, 12, 18, 24):
        s.append(f'<text x="{X(h)}" y="44" text-anchor="middle" font-family="{FONT}" font-size="10" font-weight="700" fill="{MUTED}">{local_label(h) if h < 24 else "12a"}</text>')
    s.append('</svg>')
    return ''.join(s)


def team(name, city, zone, local, chip, chip_bg, chip_ink, sun_txt, rise, set_, meet, best=False):
    b = f' <span style="padding: 1px 8px; border-radius: 999px; background: {INK}; color: #FFFFFF; font-size: 11px; font-weight: 800">Best fit</span>' if best else ''
    return f'''<div style="padding: 14px 16px 10px; border-radius: 26px; background: #FFFFFF; box-shadow: 0 4px 0 #D2E2F4; display: flex; flex-direction: column; gap: 6px">
<div style="display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap"><span style="font-weight: 900; font-size: 16px">{name}</span><span style="font-size: 13px; font-weight: 700; color: {MUTED}">{city}</span>{b}<span style="margin-left: auto; font-weight: 900; font-size: 20px">{local}</span></div>
<div style="display: flex; align-items: center; gap: 8px; font-size: 12px; color: {MUTED}"><span>{zone}</span><span style="margin-left: auto; padding: 2px 10px; border-radius: 999px; background: {chip_bg}; color: {chip_ink}; font-weight: 800">{chip}</span></div>
{strip(rise, set_, meet)}
<div style="font-size: 12px; font-weight: 700; color: #33496B">{sun_txt}</div>
</div>'''

teams = (team('Pacific', 'Los Angeles', 'PST · UTC−8 · Mon 7 Dec', '7:00 AM', 'Stretch 15 min', '#FCEBCF', '#6B4209', 'Sunrise 6:45 AM · sunset 4:43 PM', 6.75, 16.73, 7.0)
         + team('Eastern', 'New York', 'EST · UTC−5 · Mon 7 Dec', '10:00 AM', 'Preferred 15 min', '#D3EEE9', '#11594F', 'Sunrise 7:06 AM · sunset 4:29 PM', 7.1, 16.48, 10.0, True)
         + team('India', 'Kolkata', 'IST · UTC+5:30 · Mon 7 Dec', '8:30 PM', 'Stretch 15 min', '#FCEBCF', '#6B4209', 'Sunrise 6:03 AM · sunset 4:52 PM', 6.07, 16.87, 20.5))

legend = ''.join(f'<span style="display: flex; align-items: center; gap: 6px"><span style="width: 18px; height: 12px; border-radius: 4px; background: {c}"></span>{t}</span>'
                 for c, t in [(COL['pref'], 'Work 9–5'), (COL['stretch'], 'Morning 7–9 · evening 5–9'), (COL['rest'], 'Night'), ('#F7D27A', 'Daylight'), ('#2A3F6E', 'Dark')])

body = f'''<div style="min-height: 1120px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {LIGHT}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 20px">{blob_logo()}Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 4px; padding: 5px; border-radius: 999px; background: #FFFFFF; box-shadow: 0 4px 0 #D2E2F4; margin-left: auto">{nav()}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch to dark theme" style="width: 48px; height: 48px; border: 0; border-radius: 18px; background: #FFFFFF; box-shadow: 0 4px 0 #D2E2F4; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 48px; height: 48px; border: 0; border-radius: 18px; background: #FFFFFF; box-shadow: 0 4px 0 #D2E2F4; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<main style="display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start">
<section aria-label="Polar view with clock rim" style="flex: 999 1 620px; min-width: 0; box-sizing: border-box; padding: 22px; border-radius: 40px; background: #FFFFFF; box-shadow: 0 6px 0 #D2E2F4; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px">
<h1 style="margin: 0; font-size: 24px; font-weight: 900">What time is it everywhere</h1>
<div style="margin-left: auto; display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 14px; border-radius: 999px; background: {LIGHT}"><label for="tff-time" style="font-size: 13px; font-weight: 800">Mon 7 Dec, ET</label><input id="tff-time" type="time" value="10:00" style="min-height: 40px; padding: 0 10px; border: 0; border-radius: 999px; background: #FFFFFF; font: inherit; font-weight: 900; color: {INK}"></div>
</div>
{MAP}
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; font-size: 13px; font-weight: 700; color: #33496B">{legend}</div>
<div style="display: flex; align-items: center; gap: 12px; padding: 10px 16px; border-radius: 24px; background: {LIGHT}"><label for="tff-slider" style="font-size: 13px; font-weight: 800">Turn the day</label><input id="tff-slider" type="range" min="0" max="1425" step="15" value="600" style="flex: 1; accent-color: {INK}"><span style="font-size: 12px; color: {MUTED}">The rim and the night shade turn together</span></div>
</section>
<aside style="flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
<div><label for="tff-add" style="display: block; font-size: 14px; font-weight: 800; margin: 0 0 8px 6px">Add a place</label>
<div style="display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 0 8px 0 18px; border-radius: 22px; background: #FFFFFF; box-shadow: 0 4px 0 #D2E2F4; color: {MUTED}">{SEARCH}<input id="tff-add" placeholder="City or time zone, e.g. Berlin" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 16px; font-weight: 700; color: {INK}"><button style="min-height: 42px; padding: 0 16px; border: 0; border-radius: 16px; background: {INK}; color: #FFFFFF; font-weight: 900; font-size: 14px">Add</button></div></div>
<div style="display: flex; align-items: center; justify-content: space-between; padding: 0 6px"><h2 style="margin: 0; font-size: 17px; font-weight: 900">Teams · their day at 10:00 AM ET</h2><button style="min-height: 36px; border: 0; background: transparent; color: {MUTED}; font-weight: 800; font-size: 13px; text-decoration: underline">Clear example</button></div>
{teams}
<div style="padding: 16px 18px; border-radius: 26px; background: #FFFFFF; box-shadow: 0 0 0 3px {INK}; display: flex; flex-direction: column; gap: 6px">
<span style="align-self: flex-start; padding: 3px 12px; border-radius: 999px; background: #FCEBCF; color: #6B4209; font-size: 12px; font-weight: 900">No common preferred time</span>
<div style="font-size: 17px; font-weight: 900">10:00–10:15 AM ET fits everyone's acceptable hours</div>
<div style="font-size: 13px; color: {MUTED}">Tied with 10:15. Pacific and India each 15 min outside preferred. Schedules only, not calendars.</div>
</div>
</aside>
</main>
</div>'''

write('PolarClock.dc.html', page('Time Finder — F · Polar clock bezel', 'family=Nunito:wght@600;700;800;900', body, 1440, 1120))
