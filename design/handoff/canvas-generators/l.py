from mapgen3 import *

INK, MUTED, BLUE, LIGHT = '#1D3557', '#4A6283', '#3D7BD9', '#DCEAFB'
PH = LIGHT_PH
T = dict(id='L', hub=24, gutter_w=8, ph=PH, plate='#FFFFFF', ocean='#F3F8FE', slice_tint=0.34, land_fill=BLUE, land_stroke=BLUE, land_w=5,
         big_fill=BLUE, big_stroke='#FFFFFF', big_dash='1 7', big_w=3, night='#1D3166', night_op=(0.10, 0.07, 0.07, 0.10), gutter='#FFFFFF',
         rise='#E07A1F', set='#7A5BD0', terminator=False, team_tint='#FFFFFF', team_op=0.0, team_stroke=INK, team_w=5, label=MUTED,
         badge_bg=INK, badge_ring='#FFFFFF', badge_ink='#FFFFFF', lift=20, ink=INK, handle='#FFFFFF', handle_ring=INK, rim_w=34, rim_gap=30, sun=False, maxw=760, pad=78)
MAP = chunky_map(T, 'The whole map is tinted by local time of day. Drag the sun on the rim to change the time.')
# sun knob on the rim at local noon: dragging it turns the day
sx, sy = pt(G['sub'][0], R + 30)
rays = ''.join(f'M{f(sx + 30 * math.cos(math.radians(a)))} {f(sy + 30 * math.sin(math.radians(a)))}L{f(sx + 40 * math.cos(math.radians(a)))} {f(sy + 40 * math.sin(math.radians(a)))}' for a in range(0, 360, 30))
KNOB = (f'<g><path d="{rays}" stroke="#E39A23" stroke-width="5" stroke-linecap="round"/><circle cx="{f(sx)}" cy="{f(sy)}" r="25" fill="#FFC56B" stroke="#FFFFFF" stroke-width="5"/>'
        f'<path d="M{f(sx - 7)} {f(sy - 6)}l-5 6 5 6M{f(sx + 7)} {f(sy - 6)}l5 6-5 6" stroke="{INK}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>')
mx, my = pt(G['anti'][0], R + 30)
MOONK = f'<g aria-hidden="true"><circle cx="{f(mx)}" cy="{f(my)}" r="18" fill="#8E72DB" stroke="#FFFFFF" stroke-width="4"/><circle cx="{f(mx + 7)}" cy="{f(my - 6)}" r="13" fill="#3E4E85"/></g>'
MAP = MAP.replace('</svg>', MOONK + KNOB + '</svg>')
SCRUB = scrubber(T)


def token(code, name, local, ph, word):
    c = PH[ph]
    return f'''<div style="display: flex; align-items: center; gap: 14px; padding: 10px 10px 10px 12px; border-radius: 999px; background: #FFFFFF; box-shadow: 0 6px 0 #C4D8F2">
<span style="min-width: 76px; height: 56px; padding: 0 12px; box-sizing: border-box; border-radius: 999px; background: {c}; display: grid; place-items: center; color: {INK if ph == "morning" else "#FFFFFF"}; font-weight: 900; font-size: 20px; {"" if ph == "morning" else "text-shadow: 0 1px 0 rgba(0,0,0,0.25)"}">{code}</span>
<span style="flex: 1; min-width: 0"><span style="display: block; font-weight: 900; font-size: 17px">{local}</span><span style="display: block; font-size: 13px; font-weight: 700; color: {MUTED}">{name} · {word}</span></span>
<button aria-label="Remove {code}" style="width: 46px; height: 46px; border: 0; border-radius: 999px; background: {LIGHT}; color: {INK}; font-size: 20px; font-weight: 900">×</button>
</div>'''

tokens = (token('PST', 'Pacific', '7:00 AM', 'morning', 'morning')
          + token('EST', 'Eastern', '10:00 AM', 'work', 'work hours')
          + token('IST', 'India', '8:30 PM', 'evening', 'evening'))

body = f'''<div style="min-height: 1380px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {LIGHT}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 20px">
<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 22px">{blob_logo()}Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 4px; padding: 6px; border-radius: 999px; background: #FFFFFF; box-shadow: 0 6px 0 #C4D8F2; margin-left: auto">{nav()}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch to dark theme" style="width: 52px; height: 52px; border: 0; border-radius: 999px; background: #FFFFFF; box-shadow: 0 6px 0 #C4D8F2; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 52px; height: 52px; border: 0; border-radius: 999px; background: #FFFFFF; box-shadow: 0 6px 0 #C4D8F2; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<main style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<section aria-label="Polar dial" style="flex: 999 1 640px; min-width: 0; box-sizing: border-box; padding: 20px; border-radius: 56px; background: #FFFFFF; box-shadow: 0 8px 0 #C4D8F2; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px; padding: 0 10px"><h1 style="margin: 0; font-size: 28px; font-weight: 900">Drag the sun</h1><span style="font-size: 15px; font-weight: 700; color: {MUTED}">Noon is wherever the sun sits · now 10:00 AM ET, Mon 7 Dec</span></div>
{MAP}
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 18px; font-size: 14px; font-weight: 800; color: #33496B">{legend3(T, 999)}</div>
</section>
<aside style="flex: 1 1 400px; min-width: 0; display: flex; flex-direction: column; gap: 16px">
<label for="tfl-add" style="font-size: 18px; font-weight: 900; padding: 0 8px">Type a code, hit space</label>
<div style="display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 0 22px; border-radius: 999px; background: #FFFFFF; box-shadow: 0 0 0 4px {BLUE}; color: {MUTED}">{SEARCH}<input id="tfl-add" value="IST " style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 20px; font-weight: 900; color: {INK}"><span style="font-size: 13px; font-weight: 800">added ✓</span></div>
{tokens}
<div style="display: flex; flex-wrap: wrap; gap: 8px; padding: 0 8px; font-size: 13px; font-weight: 700; color: {MUTED}">Also try: <span style="font-weight: 900; color: {INK}">GMT</span><span style="font-weight: 900; color: {INK}">CET</span><span style="font-weight: 900; color: {INK}">JST</span><span style="font-weight: 900; color: {INK}">AEST</span><span>or a city name</span></div>
<div style="padding: 20px 22px; border-radius: 36px; background: {INK}; color: #FFFFFF; display: flex; flex-direction: column; gap: 8px">
<span style="align-self: flex-start; padding: 4px 12px; border-radius: 999px; background: #FCE2C6; color: #6B3A06; font-size: 12px; font-weight: 900">No common work hours</span>
<div style="font-size: 20px; font-weight: 900">Best bet: 10:00 AM ET</div>
<div style="font-size: 14px; line-height: 1.5; color: #C9D8EC">Morning for PST, evening for IST, nobody at night until 10:30. 10:15 ties.</div>
</div>
</aside>
</main>
<section aria-label="Day bar" style="box-sizing: border-box; padding: 22px 26px; border-radius: 48px; background: #FFFFFF; box-shadow: 0 8px 0 #C4D8F2; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px"><h2 style="margin: 0; font-size: 20px; font-weight: 900">Midnight to midnight, ET</h2><span style="font-size: 14px; font-weight: 700; color: {MUTED}">Same time as the sun on the dial; drag either one</span>
<label for="tfl-time" style="margin-left: auto; font-size: 14px; font-weight: 800">Start</label><input id="tfl-time" type="time" value="10:00" style="min-height: 46px; padding: 0 12px; border: 0; border-radius: 999px; background: {LIGHT}; font: inherit; font-weight: 900; color: {INK}"></div>
<div style="overflow-x: auto">{SCRUB}</div>
</section>
</div>'''

write('CandyDial.dc.html', page('Time Finder — L · Candy dial', 'family=Nunito:wght@600;700;800;900', body, 1440, 1440))
