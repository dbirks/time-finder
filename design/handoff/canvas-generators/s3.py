from mapgen5 import *

c = DARK5
INK, MUTED = c['ink'], c['muted']
RC = R + 138


def th(h):
    return math.radians(-90 + h * 15)


def cpt(h, r):
    return C + r * math.cos(th(h)), C + r * math.sin(th(h))


def carc(h0, h1, r):
    a, b = cpt(h0, r), cpt(h1, r)
    return f'M{f(a[0])} {f(a[1])}A{r} {r} 0 {1 if h1 - h0 > 12 else 0} 1 {f(b[0])} {f(b[1])}'


clock = [f'<circle cx="{C}" cy="{C}" r="{RC}" fill="none" stroke="#16224A" stroke-width="40"/>']
for q in range(48):
    h = q / 2
    r = rating(h, ROWS)
    if r != 'down':
        clock.append(f'<path d="{carc(h + 0.04, h + 0.46, RC)}" fill="none" stroke="#FFFFFF" stroke-opacity="{1 if r == "up" else 0.45}" stroke-width="28" stroke-linecap="round"/>')
for h in range(24):
    a, b = cpt(h, RC - 18), cpt(h, RC - 10)
    clock.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="#5B6B96" stroke-width="2.5" stroke-linecap="round"/>')
for h in range(0, 24, 3):
    x, y = cpt(h, RC + 42)
    lab = {0: 'midnight', 12: 'noon'}.get(h, local_label(h))
    clock.append(f'<text x="{f(x)}" y="{f(y + 6)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{20 if h % 12 == 0 else 18}" font-weight="900" fill="{INK if h % 12 == 0 else MUTED}">{lab}</text>')
for h, kind, txt in [(10.25, 'up', 'Best'), (20.75, 'mid', 'OK')]:
    x, y = cpt(h, RC + 106)
    w = 96
    clock.append(f'<g><rect x="{f(x - w / 2)}" y="{f(y - 19)}" width="{w}" height="38" rx="19" fill="{"#FFFFFF" if kind == "up" else "#16224A"}" stroke="#FFFFFF" stroke-width="2.5"/>'
                 + thumb_g(kind, x - w / 2 + 10, y - 13, 26, '#0D1530' if kind == 'up' else '#FFFFFF')
                 + f'<text x="{f(x + 14)}" y="{f(y + 7)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="18" font-weight="900" fill="{"#0D1530" if kind == "up" else "#FFFFFF"}">{txt}</text></g>')
hx, hy = cpt(10.125, RC)
ang_deg = -90 + 10.125 * 15
clock.append(f'<g transform="rotate({ang_deg + 90:.1f} {f(hx)} {f(hy)})"><rect x="{f(hx - 22)}" y="{f(hy - 30)}" width="44" height="60" rx="16" fill="#FFFFFF" stroke="#0D1530" stroke-width="4"/>'
             f'<path d="M{f(hx - 9)} {f(hy - 13)}v26M{f(hx)} {f(hy - 13)}v26M{f(hx + 9)} {f(hy - 13)}v26" stroke="#0D1530" stroke-width="3" stroke-linecap="round"/></g>')

MT = dict(MAPDARK, id='S3', marker_line='#0D1530', code_col='#9DB7E6', code_halo='#13204A', sunmoon=False, skip_hours=(0, 7, 12, 19), lift=14, pad=240, maxw=960)
MT['extras'] = [slice_codes(MT), ring_markers(MT), ''.join(clock)]
MAP = map4(MT, aria='An Eastern-time clock rings the map, rated: 10:00 to 10:30 AM is best, 8:30 to 9:00 PM is OK, all other times someone is asleep. The handle sits at 10:00 AM.')

BT = dict(id='S3', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', hi='#FFFFFF', hi_ink='#0D1530', card=c['card'], block_stroke='rgba(255,255,255,0.14)')
BARS = daybar5(BT, width=1300, rowh=34, gap=8, labelw=120, endw=120, fs=0.95, sub=False)

body = f'''<div style="min-height: 1320px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 30px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
{GLAND}
{header5(c, 'Map')}
<main style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<aside style="flex: 1 1 280px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
<div style="padding: 16px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column; gap: 10px">
<h2 style="margin: 0; font-size: 16px; font-weight: 900">Zones</h2>
<div style="display: flex; flex-wrap: wrap; gap: 8px">{chips5(c)}</div>
<div style="display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 12px; border-radius: 16px; background: {c["card2"]}; color: {MUTED}">{SEARCH}<label for="ts3-add" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Add a zone</label><input id="ts3-add" placeholder="Add, or click a slice" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 14px; font-weight: 800; color: {INK}"></div>
</div>
<div style="padding: 16px; border-radius: 28px; background: {c["card"]}; font-size: 13px; line-height: 1.5; font-weight: 700; color: {MUTED}"><b style="color: {INK}">Inner ring</b>: the sky right now at each place. <b style="color: {INK}">Outer ring</b>: Eastern-time clock; drag the handle. White is best, grey is OK, empty means someone is asleep.</div>
</aside>
<section aria-label="Polar view" style="flex: 999 1 700px; min-width: 0">{MAP}</section>
<aside style="flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 14px">{best5(c)}</aside>
</main>
<section aria-label="Docked timeline" style="padding: 14px 18px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column; gap: 8px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px">
<button style="min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; background: {c["card2"]}; color: {INK}; font-weight: 900; font-size: 15px">‹ Sun</button>
<button style="min-height: 44px; padding: 0 18px; border: 0; border-radius: 999px; background: #EAF1FF; color: #0D1530; font-weight: 900; font-size: 15px">Mon 7 Dec</button>
<button style="min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; background: {c["card2"]}; color: {INK}; font-weight: 900; font-size: 15px">Tue ›</button>
<span style="font-size: 13px; font-weight: 700; color: {MUTED}">Date lives down here with the timeline</span>
<button style="margin-left: auto; min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; background: {c["card2"]}; color: {INK}; font-weight: 900; font-size: 14px">Expand timeline ⌃</button>
</div>
<div style="overflow-x: auto">{BARS}</div>
</section>
</div>'''

write('MapFocus.dc.html', page('Time Finder — S3 · Map focus, timeline docked', 'family=Nunito:wght@600;700;800;900', body, 1440, 1320))
