from mn import *

c = DARK
INK, MUTED = c['ink'], c['muted']
BT = dict(id='Q', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', dark=True, block_stroke='rgba(255,255,255,0.14)')
BARS = daybar4(BT, width=1300, rowh=80, gap=16, labelw=200, endw=150, fs=1.3)
MAP = map4(dict(MAPDARK, id='Qm', maxw=620, rim_labels=True), aria='PST, EST and IST slices are lifted and outlined.')

body = f'''<div style="min-height: 1200px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 22px">
{header(c)}
<section aria-label="Day bars" style="display: flex; flex-direction: column; gap: 14px">
<div style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px">
<div><span style="display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px; background: {c["good_bg"]}; color: {c["good_ink"]}; font-size: 13px; font-weight: 900"><span style="width: 10px; height: 10px; border-radius: 999px; background: {GOOD}"></span>2 windows work for everyone</span>
<h1 style="margin: 8px 0 0; font-size: 38px; line-height: 1.1; font-weight: 900">Mon 7 Dec · 10:00 AM ET</h1></div>
<div style="margin-left: auto; display: flex; flex-wrap: wrap; gap: 10px; align-items: center">{sky_legend(dict(label=MUTED), 320)}
<label for="tq-time" style="font-size: 14px; font-weight: 800">Start</label><input id="tq-time" type="time" value="10:00" style="min-height: 48px; padding: 0 12px; border: 0; border-radius: 16px; background: {c["card"]}; font: inherit; font-size: 17px; font-weight: 900; color: {INK}; color-scheme: dark"></div>
</div>
<div style="overflow-x: auto; padding: 18px 20px; border-radius: 36px; background: {c["card"]}">{BARS}</div>
</section>
<main style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<section aria-label="Polar view" style="flex: 1 1 560px; min-width: 0">{MAP}</section>
<aside style="flex: 1 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 16px">{best_card(c, "tq")}{zones_card(c, "tq")}</aside>
</main>
</div>'''

write('BarsHero.dc.html', page('Time Finder — Q · Day bars as the hero', 'family=Nunito:wght@600;700;800;900', body, 1440, 1200))
