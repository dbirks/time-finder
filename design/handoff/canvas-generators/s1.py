from mapgen5 import *

c = DARK5
INK, MUTED = c['ink'], c['muted']
MT = dict(MAPDARK, id='S1', marker_line='#0D1530', code_col='#9DB7E6', code_halo='#13204A', sunmoon=False, skip_hours=(0, 7, 12, 19), lift=0, pad=96, maxw=900)
MT['extras'] = [slice_codes(MT, skip=(-5,)), hover_slice(MT, 9, 'Click to add JST', 'Tokyo · 12:00 AM Tue'), ring_markers(MT)]
MAP = map4(MT, teams=[TEAMS4[1]], aria='Only EST is added so far. Each slice is labeled with its zone code; the JST slice is hovered.')

DROP = dropdown(c, 'ist', [
    ('Time zone codes', [('zone', 'IST · India Standard Time', 'UTC+5:30 · Asia/Kolkata · India, Sri Lanka', '8:30 PM', 5.5, True),
                         ('zone', 'IST · Israel Standard Time', 'UTC+2 · Asia/Jerusalem', '5:00 PM', 2, False),
                         ('zone', 'IST · Irish Standard Time', "Ireland's summer time · not in use on 7 Dec (GMT now)", '3:00 PM', 0, False)]),
    ('Cities', [('city', 'Istanbul', 'Türkiye · TRT · UTC+3', '6:00 PM', None, False)]),
    ('Countries', [('country', 'Israel', 'One zone · IST UTC+2', '5:00 PM', None, False)]),
], 'ts1-add')

EST_ONLY = daybar5(dict(id='S1', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', hi='#FFFFFF', hi_ink='#0D1530', card=c['card'], block_stroke='rgba(255,255,255,0.14)'),
                   rows=(ROWS[0],), ratings=False, rowh=52)

body = f'''<div style="min-height: 1460px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 22px">
{GLAND}
{header5(c, 'Map')}
<main style="display: flex; flex-wrap: wrap; gap: 28px; align-items: flex-start">
<section aria-label="Polar view" style="flex: 999 1 720px; min-width: 0; display: flex; flex-direction: column; gap: 8px">
<div style="text-align: center"><h1 style="margin: 0; font-size: 34px; font-weight: 900">Who's meeting?</h1><p style="margin: 6px 0 0; font-size: 15px; font-weight: 700; color: {MUTED}">Click slices on the map, or type a code, city or country.</p></div>
{MAP}
</section>
<aside style="flex: 1 1 400px; min-width: 0; display: flex; flex-direction: column; gap: 14px">
<div style="padding: 18px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; align-items: center; gap: 10px"><h2 style="margin: 0; font-size: 16px; font-weight: 900">Zones</h2><span style="font-size: 13px; font-weight: 700; color: {MUTED}">EST added from your device</span></div>
<div style="display: flex; flex-wrap: wrap; gap: 8px">{chips5(c, (("EST", -5, 10),))}</div>
{DROP}
</div>
<div style="padding: 16px 18px; border-radius: 24px; background: {c["card"]}; font-size: 13px; line-height: 1.5; font-weight: 700; color: {MUTED}">Codes show their full name underneath and a little globe of where they are. Cities get a pin, countries a flag. Fuzzy matching: "kolk", "india" and "+5:30" all find IST.</div>
</aside>
</main>
<section aria-label="Timeline preview" style="padding: 20px 24px; border-radius: 32px; background: {c["card"]}; display: flex; flex-direction: column; gap: 6px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px"><h2 style="margin: 0; font-size: 18px; font-weight: 900">Timeline</h2><span style="font-size: 14px; font-weight: 700; color: {MUTED}">Add one more zone and everyone's day lines up here</span></div>
<div style="overflow-x: auto">{EST_ONLY}</div>
</section>
</div>'''

write('Start.dc.html', page('Time Finder — S1 · Start: click slices or search', 'family=Nunito:wght@600;700;800;900', body, 1440, 1460))
