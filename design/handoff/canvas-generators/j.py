from mapgen3 import *

INK, MUTED, BLUE, LIGHT = '#EAF1FF', '#A8B8D8', '#8DB8FF', '#0E1830'
T = dict(id='J', hub=26, gutter_w=6, ph=DARK_PH, plate='#16244A', ocean='#1B2D57', land_fill='#2C4A8A', land_stroke='#8DB8FF', land_w=3,
         big_fill='#2C4A8A', big_stroke='#CFE0FF', big_dash='1 7', big_w=3, slice_tint=0.30, night='#040A1A', night_op=(0.30, 0.18, 0.18, 0.24),
         gutter='#16244A', rise='#F7A85E', set='#B9A0F7', team_tint='#9EC2FF', team_op=0.16, team_stroke='#FFFFFF', label='#A8B8D8',
         badge_bg='#0E1830', badge_ring='#FFFFFF', badge_ink='#FFFFFF', lift=16, ink='#EAF1FF', handle='#0E1830', handle_ring='#FFFFFF',
         sun_col='#F7A85E', sun_halo='#16244A', shadow='#000000', shadow_op=0.5)
MAP = chunky_map(T, 'Whole slices are tinted by local time of day. PST, EST and IST slices are lifted.')
SCRUB = scrubber(T)


def chip(code, name, col):
    return (f'<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 6px 0 14px; border-radius: 999px; background: {LIGHT}; font-weight: 900; font-size: 15px">'
            f'<span style="width: 10px; height: 10px; border-radius: 999px; background: {col}"></span>{code}<span style="font-size: 12px; font-weight: 700; color: {MUTED}">{name}</span>'
            f'<button aria-label="Remove {code}" style="width: 30px; height: 30px; border: 0; border-radius: 999px; background: #16244A; color: {INK}; font-size: 16px; line-height: 1">×</button></span>')

def team(code, name, city, local, ph, word, best=False):
    b = f'<span style="padding: 1px 9px; border-radius: 999px; background: {INK}; color: #0E1830; font-size: 11px; font-weight: 800">Best fit</span>' if best else ''
    return f'''<div style="display: flex; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 24px; background: #16244A; box-shadow: 0 5px 0 #0A1226">
<span style="width: 54px; height: 54px; border-radius: 20px; background: {DARK_PH[ph]}; flex: none; display: grid; place-items: center; color: #0E1830; font-weight: 900; font-size: 15px">{code}</span>
<span style="flex: 1; min-width: 0"><span style="display: flex; gap: 8px; align-items: center; font-weight: 900; font-size: 16px">{name}{b}</span><span style="display: block; font-size: 13px; color: {MUTED}">{city}</span></span>
<span style="text-align: right"><span style="display: block; font-weight: 900; font-size: 22px">{local}</span><span style="display: block; font-size: 12px; font-weight: 800; color: #C3D1EA">{word}</span></span>
</div>'''

teams = (team('EST', 'Eastern', 'UTC−5 · Mon 7 Dec', '10:00 AM', 'work', 'Work hours', True)
         + team('PST', 'Pacific', 'UTC−8 · Mon 7 Dec', '7:00 AM', 'morning', 'Early morning')
         + team('IST', 'India', 'UTC+5:30 · Mon 7 Dec', '8:30 PM', 'evening', 'Evening'))

body = f'''<div style="min-height: 1380px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {LIGHT}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 20px">
<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 22px">{blob_logo('#2C4A8A', '#EAF1FF', '#8DB8FF')}Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 4px; padding: 5px; border-radius: 999px; background: #16244A; box-shadow: 0 5px 0 #0A1226; margin-left: auto">{nav(on='background: #EAF1FF; color: #0E1830', off='background: transparent; color: #C3D1EA')}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch to dark theme" style="width: 50px; height: 50px; border: 0; border-radius: 20px; background: #16244A; box-shadow: 0 5px 0 #0A1226; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 50px; height: 50px; border: 0; border-radius: 20px; background: #16244A; box-shadow: 0 5px 0 #0A1226; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<main style="display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start">
<section aria-label="Polar view" style="flex: 999 1 620px; min-width: 0; box-sizing: border-box; padding: 22px; border-radius: 44px; background: #16244A; box-shadow: 0 6px 0 #0A1226; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px"><h1 style="margin: 0; font-size: 26px; font-weight: 900">Who\'s awake at 10:00 AM ET</h1><span style="font-size: 15px; font-weight: 700; color: {MUTED}">Mon 7 Dec · 3:00 PM UTC</span></div>
{MAP}
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 18px; font-size: 13px; font-weight: 800; color: #C3D1EA">{legend3(T)}</div>
</section>
<aside style="flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 16px">
<div style="padding: 18px; border-radius: 32px; background: #16244A; box-shadow: 0 5px 0 #0A1226; display: flex; flex-direction: column; gap: 10px">
<label for="tfj-add" style="font-size: 16px; font-weight: 900">Type a zone or a city</label>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 60px; padding: 8px 12px; border-radius: 24px; box-shadow: inset 0 0 0 3px {BLUE}">
{chip("PST", "Pacific", DARK_PH["morning"])}{chip("EST", "Eastern", DARK_PH["work"])}{chip("IST", "India", DARK_PH["evening"])}
<input id="tfj-add" value="CE" role="combobox" aria-expanded="true" aria-controls="tfj-list" style="flex: 1; min-width: 70px; min-height: 40px; border: 0; outline: 0; background: transparent; font: inherit; font-size: 17px; font-weight: 900; color: {INK}">
</div>
<ul id="tfj-list" role="listbox" aria-label="Matching zones" style="list-style: none; margin: 0; padding: 6px; border-radius: 22px; background: {LIGHT}">
<li role="option" aria-selected="true" style="display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 16px; background: #16244A"><span style="font-weight: 900; font-size: 16px; width: 50px">CET</span><span style="flex: 1; font-size: 13px; font-weight: 700; color: {MUTED}">Central European · UTC+1</span><span style="font-weight: 900">4:00 PM</span></li>
<li role="option" aria-selected="false" style="display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 16px"><span style="font-weight: 900; font-size: 16px; width: 50px">CEST</span><span style="flex: 1; font-size: 13px; font-weight: 700; color: {MUTED}">Central European summer · not in effect on 7 Dec</span></li>
</ul>
<p style="margin: 0; font-size: 12px; font-weight: 700; color: {MUTED}">Enter adds it. IST could mean India, Irish or Israel time; using India. <button style="border: 0; background: none; padding: 0; font: inherit; color: {INK}; text-decoration: underline">Change</button></p>
</div>
{teams}
<div style="padding: 18px 20px; border-radius: 28px; background: {INK}; color: #0E1830; display: flex; flex-direction: column; gap: 6px">
<span style="align-self: flex-start; padding: 3px 12px; border-radius: 999px; background: #FCE2C6; color: #6B3A06; font-size: 12px; font-weight: 900">No common work hours</span>
<div style="font-size: 18px; font-weight: 900">10:00–10:15 AM ET works for everyone</div>
<div style="font-size: 13px; color: #33466E">PST is in its morning, IST in its evening. 10:15 ties.</div>
</div>
</aside>
</main>
<section aria-label="Day bar" style="box-sizing: border-box; padding: 22px 26px; border-radius: 40px; background: #16244A; box-shadow: 0 6px 0 #0A1226; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px"><h2 style="margin: 0; font-size: 20px; font-weight: 900">Mon 7 Dec, midnight to midnight</h2><span style="font-size: 14px; font-weight: 700; color: {MUTED}">Drag the handle or use arrow keys · 15-minute steps</span>
<label for="tfj-time" style="margin-left: auto; font-size: 14px; font-weight: 800">Start</label><input id="tfj-time" type="time" value="10:00" style="min-height: 44px; padding: 0 12px; border: 0; border-radius: 16px; background: {LIGHT}; font: inherit; font-weight: 900; color: {INK}; color-scheme: dark"></div>
<div style="overflow-x: auto">{SCRUB}</div>
</section>
</div>'''

write('MoodyNight.dc.html', page('Time Finder — J · Moody night', 'family=Nunito:wght@600;700;800;900', body, 1440, 1420))
