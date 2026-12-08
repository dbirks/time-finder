from mn import *

c = dict(LIGHTT, bg='#DCEAFB')
INK, MUTED = c['ink'], c['muted']
RC = R + 120


def th(h):
    return math.radians(-90 + h * 15)


def cpt(h, r):
    return C + r * math.cos(th(h)), C + r * math.sin(th(h))


def carc(h0, h1, r):
    a, b = cpt(h0, r), cpt(h1, r)
    large = 1 if (h1 - h0) > 12 else 0
    return f'M{f(a[0])} {f(a[1])}A{r} {r} 0 {large} 1 {f(b[0])} {f(b[1])}'


clock = [f'<circle cx="{C}" cy="{C}" r="{RC}" fill="none" stroke="#FFFFFF" stroke-width="40"/>',
         f'<circle cx="{C}" cy="{C}" r="{RC + 20}" fill="none" stroke="#C4D8F2" stroke-width="2"/><circle cx="{C}" cy="{C}" r="{RC - 20}" fill="none" stroke="#C4D8F2" stroke-width="2"/>']
for h0, h1 in [(10, 10.5), (20.5, 21)]:
    clock.append(f'<path d="{carc(h0, h1, RC)}" fill="none" stroke="{GOOD}" stroke-width="30" stroke-linecap="round"/>')
for q in range(96):
    h = q / 4
    a, b = cpt(h, RC - 14), cpt(h, RC - (4 if h % 1 else -2))
    if h % 1 == 0:
        clock.append(f'<line x1="{f(a[0])}" y1="{f(a[1])}" x2="{f(b[0])}" y2="{f(b[1])}" stroke="#7F96B8" stroke-width="2.5" stroke-linecap="round"/>')
for h in range(0, 24, 3):
    x, y = cpt(h, RC + 40)
    lab = {0: 'midnight', 12: 'noon'}.get(h, local_label(h))
    clock.append(f'<text x="{f(x)}" y="{f(y + 6)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{19 if h % 12 == 0 else 17}" font-weight="900" fill="{INK}">{lab}</text>')
for h in (10.125, 20.625):
    x, y = cpt(h, RC + 40)
for h, lab in [(10, '10:00'), (20.5, '8:30p')]:
    x, y = cpt(h + 0.25, RC + 44)
hx, hy = cpt(10.125, RC)
clock.append(f'<g><circle cx="{f(hx)}" cy="{f(hy)}" r="30" fill="{GOOD}" stroke="#FFFFFF" stroke-width="6"/><path d="M{f(hx - 7)} {f(hy - 8)}v16M{f(hx)} {f(hy - 8)}v16M{f(hx + 7)} {f(hy - 8)}v16" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/></g>')
tx, ty = cpt(10.125, RC + 80)
clock.append(f'<g><rect x="{f(tx - 64)}" y="{f(ty - 20)}" width="128" height="40" rx="20" fill="{INK}"/><text x="{f(tx)}" y="{f(ty + 7)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="19" font-weight="900" fill="#FFFFFF">10:00 ET</text></g>')
gx, gy = cpt(20.75, RC + 80)
clock.append(f'<g><rect x="{f(gx - 58)}" y="{f(gy - 17)}" width="116" height="34" rx="17" fill="#FFFFFF" stroke="{GOOD}" stroke-width="3"/><text x="{f(gx)}" y="{f(gy + 6)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="16" font-weight="900" fill="{GOOD_INK}">8:30 PM too</text></g>')

MT = dict(id='P', ocean='#F3F8FE', tint=0.42, land='#3D7BD9', coast='#3D7BD9', coast_w=3, big_col='#FFFFFF', night='#1D3166', night_op=(0.14, 0.08, 0.08, 0.12),
          gutter='#FFFFFF', gutter_w=4, team='#1D3557', team_w=5, badge_bg='#1D3557', badge_ring='#FFFFFF', badge_ink='#FFFFFF', notch='#FFFFFF',
          label='#4A6283', label_strong='#1D3557', lift=18, rim_labels=False, rim_w=26, pad=210, maxw=980, extras=clock)
MAP = map4(MT, aria='An Eastern-time clock rings the map. A green handle sits at 10:00 AM; green arcs mark 10:00 to 10:30 AM and 8:30 to 9:00 PM, when every team can make it.')

body = f'''<div style="min-height: 1300px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
{header(c)}
<main style="display: flex; flex-wrap: wrap; gap: 26px; align-items: flex-start">
<section aria-label="Dial" style="flex: 999 1 720px; min-width: 0; display: flex; flex-direction: column; gap: 6px">
<div style="text-align: center"><h1 style="margin: 0; font-size: 34px; font-weight: 900">Drag the meeting around the clock</h1><p style="margin: 6px 0 0; font-size: 15px; font-weight: 700; color: {MUTED}">The outer ring is Eastern time. Green is when everyone can make it. The Earth's sky turns with the handle.</p></div>
{MAP}
<div style="display: flex; justify-content: center">{sky_legend(dict(label=MUTED), 360)}</div>
</section>
<aside style="flex: 1 1 360px; min-width: 0; display: flex; flex-direction: column; gap: 16px">{zones_card(c, "tp")}{best_card(c, "tp")}{teams_card(c)}</aside>
</main>
</div>'''

write('DragTheMeeting.dc.html', page('Time Finder — P · Drag the meeting', 'family=Nunito:wght@600;700;800;900', body, 1440, 1300))
