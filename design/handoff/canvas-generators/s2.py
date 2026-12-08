from mapgen5 import *

c = DARK5
INK, MUTED = c['ink'], c['muted']
BT = dict(id='S2', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', hi='#FFFFFF', hi_ink='#0D1530', card=c['card'], block_stroke='rgba(255,255,255,0.14)')
BARS = daybar5(BT, width=1300, rowh=74, gap=14, labelw=200, endw=150, fs=1.25)
MT = dict(MAPDARK, id='S2m', marker_line='#0D1530', code_col='#9DB7E6', code_halo='#13204A', sunmoon=False, skip_hours=(0, 7, 12, 19), lift=12, pad=96, maxw=470, rim_labels=False)
MT['extras'] = [ring_markers(MT)]
MAP = map4(MT, aria='Small map: PST, EST and IST slices lifted.')

SWAP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h13l-3-3M20 15H7l3 3"/></svg>'

body = f'''<div style="min-height: 1460px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 20px">
{GLAND}
{header5(c, 'Timeline')}
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px; border-radius: 28px; background: {c["card"]}">
{chips5(c)}
<label for="ts2-add" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Add a zone, city or country</label>
<div style="flex: 1; min-width: 200px; display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 14px; border-radius: 999px; background: {c["card2"]}; color: {MUTED}">{SEARCH}<input id="ts2-add" placeholder="Add a code, city or country" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px; font-weight: 800; color: {INK}"></div>
<button style="min-height: 48px; padding: 0 16px; border: 0; border-radius: 999px; background: {c["card2"]}; color: {INK}; font-weight: 900; font-size: 15px">Mon 7 Dec ▾</button>
<button style="min-height: 48px; padding: 0 16px; border: 0; border-radius: 999px; background: {c["card2"]}; color: {INK}; font-weight: 900; font-size: 15px">15 min ▾</button>
</div>
<section aria-label="Timeline" style="display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 14px">
<h1 style="margin: 0; font-size: 36px; line-height: 1.1; font-weight: 900">Best: 10:00 AM ET</h1>
<span style="font-size: 15px; font-weight: 700; color: {MUTED}">7 AM in LA · 8:30 PM in Kolkata</span>
<span style="margin-left: auto">{sky_legend(dict(label=MUTED), 320)}</span>
</div>
<div style="overflow-x: auto; padding: 16px 20px 12px; border-radius: 36px; background: {c["card"]}">{BARS}</div>
</section>
<main style="display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start">
<section aria-label="Map" style="flex: 1 1 440px; min-width: 0; padding: 14px; border-radius: 32px; background: {c["card"]}; display: flex; flex-direction: column; gap: 6px">
<div style="display: flex; align-items: center; gap: 10px; padding: 4px 6px 0"><h2 style="margin: 0; font-size: 16px; font-weight: 900">Map at 10:00 AM ET</h2><button style="margin-left: auto; display: flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border: 0; border-radius: 999px; background: {c["card2"]}; color: {INK}; font-weight: 900; font-size: 13px">{SWAP}Make map big</button></div>
{MAP}
</section>
<div style="flex: 1 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 16px">{best5(c)}
<div style="padding: 16px 18px; border-radius: 28px; background: {c["card"]}; display: flex; align-items: center; gap: 10px; flex-wrap: wrap"><label for="ts2-time" style="flex: 1; min-width: 160px; font-size: 14px; font-weight: 900">Already have a time? Check it</label><input id="ts2-time" type="time" value="10:00" style="min-height: 46px; padding: 0 12px; border: 0; border-radius: 16px; background: {c["card2"]}; font: inherit; font-weight: 900; color: {INK}; color-scheme: dark"></div>
</div>
</main>
</div>'''

write('TimelineFocus.dc.html', page('Time Finder — S2 · Timeline focus', 'family=Nunito:wght@600;700;800;900', body, 1440, 1460))
