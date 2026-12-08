from mn import *

c = DARK
INK, MUTED = c['ink'], c['muted']
MAP = map4(dict(MAPDARK, id='R', maxw=370, pad=62, rim_labels=False, badge_fs=30, lift=16, rim_w=40),
           aria='PST, EST and IST slices are lifted.')
BAR = daybar4(dict(id='R', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', dark=True, block_stroke='rgba(255,255,255,0.14)'),
              width=700, labelw=118, endw=10, fs=1.7, rowh=52, gap=12, step=6, sub=False)

icons = ''.join(f'<button aria-label="{n} view"{" aria-pressed=\"true\"" if n == "Polar" else ""} style="width: 56px; height: 48px; border: 0; border-radius: 16px; display: grid; place-items: center; {"background: #EAF1FF; color: #0D1530" if n == "Polar" else "background: transparent; color: #C3D1EA"}">{icon(n, 22)}</button>' for n in ICONS)
chip = lambda code, h: (f'<span style="display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 4px 0 12px; border-radius: 999px; background: {c["chip"]}; font-weight: 900; font-size: 16px">'
                        f'<span style="width: 12px; height: 12px; border-radius: 999px; background: {sky(h)}"></span>{code}<button aria-label="Remove {code}" style="width: 36px; height: 36px; border: 0; border-radius: 999px; background: {c["card"]}; color: {INK}; font-size: 16px">×</button></span>')

body = f'''<div style="width: 390px; height: 1100px; box-sizing: border-box; overflow: hidden; padding: 16px 14px 0; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 14px">
<header style="display: flex; align-items: center; gap: 8px"><div style="display: flex; align-items: center; gap: 8px; font-weight: 900; font-size: 19px">{blob_logo(*c["logo"])}Time Finder</div><button aria-label="Settings" style="margin-left: auto; width: 44px; height: 44px; border: 0; border-radius: 16px; background: {c["card"]}; color: {INK}; display: grid; place-items: center">{SLIDERS}</button></header>
<div style="padding: 12px; border-radius: 24px; background: {c["card"]}; display: flex; flex-wrap: wrap; gap: 8px; align-items: center">
{chip("PST", 7)}{chip("EST", 10)}{chip("IST", 20.5)}
<label for="tr-add" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Add a zone</label>
<input id="tr-add" placeholder="+ zone" style="flex: 1; min-width: 70px; min-height: 44px; border: 0; outline: 0; background: transparent; font: inherit; font-size: 16px; font-weight: 800; color: {INK}">
</div>
<section aria-label="Polar view">{MAP}</section>
<div style="padding: 16px; border-radius: 24px; background: {GOOD}; color: #FFFFFF; display: flex; flex-direction: column; gap: 4px">
<span style="font-size: 12px; font-weight: 900; opacity: 0.9">BEST TIME · WORKS FOR EVERYONE</span>
<span style="font-size: 24px; font-weight: 900">10:00 AM ET</span>
<span style="font-size: 13px; font-weight: 700">7:00 AM in LA · 8:30 PM in Kolkata · also 8:30 PM ET</span>
</div>
<section aria-label="Day bar" style="padding: 14px 12px; border-radius: 24px; background: {c["card"]}; display: flex; flex-direction: column; gap: 8px">
<div style="display: flex; align-items: center; justify-content: space-between"><h2 style="margin: 0; font-size: 15px; font-weight: 900">Mon 7 Dec · ET</h2><span style="font-size: 12px; font-weight: 700; color: {MUTED}">drag the handle</span></div>
{BAR}
</section>
<nav aria-label="Views" style="margin-top: auto; display: flex; justify-content: space-between; padding: 10px 6px 18px; border-top: 1px solid {c["line"]}">{icons}</nav>
</div>'''

write('Phone.dc.html', page('Time Finder — R · Phone', 'family=Nunito:wght@600;700;800;900', body, 390, 1100))
