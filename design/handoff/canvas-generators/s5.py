from mapgen5 import *

c = DARK5
INK, MUTED = c['ink'], c['muted']

MAP1 = map4(dict(MAPDARK, id='P1', maxw=290, pad=60, rim_labels=False, badge_fs=30, lift=0, sunmoon=False, code_col='#9DB7E6', code_halo='#13204A',
                 extras=[]), teams=[TEAMS4[0]], aria='PST added. Tap any slice to add it.')
MAP3 = map4(dict(MAPDARK, id='P3', maxw=350, pad=60, rim_labels=False, badge_fs=30, lift=14, sunmoon=False), aria='PST, EST and IST lifted at 10:00 AM ET.')
BT = dict(id='P2', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', hi='#FFFFFF', hi_ink='#0D1530', card=c['card'], block_stroke='rgba(255,255,255,0.14)')
BARS = daybar5(BT, width=700, rowh=60, gap=12, labelw=110, endw=10, fs=1.6, step=6, sub=False)

DROP = dropdown(c, 'est', [
    ('Time zone codes', [('zone', 'EST · Eastern', 'UTC−5 · New York, Toronto', '10:00 AM', -5, True)]),
    ('Countries', [('country', 'Estonia', 'EET · UTC+2', '5:00 PM', None, False)])], 'ts5-add')


def phone(title, inner, tabs_active='Map'):
    tabs_html = ''.join(f'<button{" aria-pressed=\"true\"" if n == tabs_active else ""} style="flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 46px; border: 0; border-radius: 999px; font-weight: 900; font-size: 14px; {c["nav_on"] if n == tabs_active else c["nav_off"]}">{icon(ic, 18)}{n}</button>' for n, ic in [('Map', 'Polar'), ('Timeline', 'Timeline')])
    return f'''<div style="width: 390px; height: 844px; box-sizing: border-box; flex: none; border-radius: 52px; border: 10px solid #070B18; background: {c["bg"]}; overflow: hidden; display: flex; flex-direction: column">
<div style="padding: 18px 16px 10px; display: flex; align-items: center; gap: 8px"><span style="font-weight: 900; font-size: 18px">{title}</span><button aria-label="Settings" style="margin-left: auto; width: 44px; height: 44px; border: 0; border-radius: 16px; background: {c["card"]}; color: {INK}; display: grid; place-items: center">{SLIDERS}</button></div>
<div style="flex: 1; min-height: 0; padding: 0 14px; display: flex; flex-direction: column; gap: 12px">{inner}</div>
<nav aria-label="Views" style="display: flex; gap: 6px; margin: 10px 14px 16px; padding: 5px; border-radius: 999px; background: {c["card"]}">{tabs_html}</nav>
</div>'''


p1 = phone('1 · Who\'s meeting?', f'''<div style="display: flex; flex-wrap: wrap; gap: 6px">{chips5(c, (("PST", -8, 7),))}</div>
{DROP}
{MAP1}
<p style="margin: 0; text-align: center; font-size: 13px; font-weight: 700; color: {MUTED}">Or tap a slice on the map</p>''')

p2 = phone('2 · Everyone lined up', f'''<div style="display: flex; flex-wrap: wrap; gap: 6px">{chips5(c)}</div>
<div style="padding: 10px 8px; border-radius: 24px; background: {c["card"]}">{BARS}</div>
{best5(c)}''', 'Timeline')

p3 = phone('3 · Pick it', f'''{MAP3}
<div style="padding: 18px; border-radius: 28px; background: #FFFFFF; color: #0D1530; display: flex; flex-direction: column; gap: 6px">
<span style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 900">{thumb("up", 20)}BEST FOR EVERYONE</span>
<span style="font-size: 28px; font-weight: 900">10:00 AM ET</span>
<span style="font-size: 14px; font-weight: 700; color: #4A6283">Mon 7 Dec · 7 AM LA · 8:30 PM Kolkata</span>
<div style="display: flex; gap: 8px; margin-top: 6px"><button style="flex: 1; min-height: 48px; border: 0; border-radius: 999px; background: #0D1530; color: #FFFFFF; font-weight: 900; font-size: 15px">Copy</button><button style="flex: 1; min-height: 48px; border: 2px solid #0D1530; border-radius: 999px; background: transparent; color: #0D1530; font-weight: 900; font-size: 15px">.ics</button></div>
</div>''')

ARROW = '<svg width="56" height="24" viewBox="0 0 56 24" aria-hidden="true"><path d="M2 12h48M40 3l10 9-10 9" fill="none" stroke="#1D3557" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'

body = f'''<div style="width: 1440px; height: 1000px; box-sizing: border-box; padding: 40px 48px; background: #E8F1FB; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 24px">
{GLAND}
<div style="color: #1D3557"><h1 style="margin: 0; font-size: 32px; font-weight: 900">On a phone: add, line up, pick</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: #4A6283">Map and Timeline are the only two tabs. The best time follows you between them.</p></div>
<div style="display: flex; align-items: center; justify-content: space-between">{p1}{ARROW}{p2}{ARROW}{p3}</div>
</div>'''

write('PhoneFlow.dc.html', page('Time Finder — S5 · Phone flow', 'family=Nunito:wght@600;700;800;900', body, 1440, 1000))
