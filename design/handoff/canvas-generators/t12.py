from mapgen6 import *

P = sys.argv[1]
MAPD = dict(MAPDARK, land='#101B3E', coast='#C9DBFF', coast_w=1.8, big_col='#C9DBFF', ocean='#30477F', tint=0.75, night_op=(0.40, 0.18, 0.18, 0.24),
            marker_line='#0D1530', code_col='#AFC6F0', code_halo='#101B3E', sunmoon=False, skip_hours=(0, 7, 12, 19))
MAPL = dict(MAPLIGHT, land='#1D3557', coast='#1D3557', coast_w=1.6, big_col='#9FC0F0', ocean='#CFE2F7', tint=0.85, night='#0D1530', night_op=(0.22, 0.12, 0.12, 0.16),
            marker_line='#FFFFFF', code_col='#1D3557', code_halo='#E8F1FB', sunmoon=False, skip_hours=(0, 7, 12, 19), gutter='#E8F1FB')
DARK6 = dict(DARK5)
LIGHT6 = dict(LIGHT5)


def t1():
    c = DARK6
    INK, MUTED = c['ink'], c['muted']
    MT = dict(MAPD, id='T1', lift=0, pad=100, maxw=940)
    MT['extras'] = [slice_codes(MT, skip=(-5,)), ring_markers6(MT), hover_slice6(MT, 9, 'Click to add JST', 'Tokyo · 12:00 AM Tue')]
    MAP = map4(MT, teams=[TEAMS4[1]], aria='Only EST is added. Every slice carries its zone code; the JST slice is hovered, shown as a bolder, rounded version of its own night color.')
    body = f'''<div style="min-height: 1360px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
{GLAND}
{header6(c)}
<section aria-label="Add time zones" style="display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center">
<h1 style="margin: 0; font-size: 42px; line-height: 1.1; font-weight: 900">Add everyone's time zones</h1>
<p style="margin: 0; font-size: 16px; font-weight: 700; color: {MUTED}">Type a code, city or country, or click a slice. We'll line up everyone's day.</p>
<div style="width: 100%; max-width: 760px; display: flex; flex-direction: column; gap: 10px; text-align: left">
<div style="display: flex; align-items: center; gap: 10px; min-height: 62px; padding: 0 20px; border-radius: 999px; background: {c["card"]}; box-shadow: inset 0 0 0 3px #9CC2FF; color: {MUTED}">{SEARCH}<label for="tt1-add" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Add a time zone, city or country</label><input id="tt1-add" placeholder="EST, Tokyo, India…" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 19px; font-weight: 800; color: {INK}"><span style="font-size: 13px; font-weight: 800">Enter to add</span></div>
<div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center">{chip6(c, "EST", -5, 10, "Eastern")}<span style="font-size: 13px; font-weight: 700; color: {MUTED}">from your device</span></div>
</div>
</section>
<section aria-label="Map" style="display: flex; flex-direction: column; gap: 6px">{MAP}</section>
<p style="margin: 0; text-align: center; font-size: 14px; font-weight: 700; color: {MUTED}">Already have a time in mind? <button style="border: 0; background: none; padding: 0; font: inherit; color: {INK}; text-decoration: underline">Check a time</button></p>
</div>'''
    write('Landing.dc.html', page('Time Finder — T1 · Landing', 'family=Nunito:wght@600;700;800;900', body, 1440, 1360))


def t2(c, mt, name, title, uid, block_stroke):
    INK, MUTED = c['ink'], c['muted']
    BT = dict(id=uid, ink=INK, label=MUTED, handle=c['hi'], handle_ink=c['hi_ink'], empty='#22315F' if c['scheme'] == 'dark' else '#E1E8F2', hi=c['hi'], hi_ink=c['hi_ink'], card=c['card'], block_stroke=block_stroke)
    BARS = daybar6(BT, rows=ROWS6, width=1000, rowh=48, gap=10, labelw=150, endw=110, fs=1.05)
    MT = dict(mt, id=uid + 'm', lift=10, pad=100, maxw=420, rim_labels=False, badge_fs=22)
    MT['extras'] = [ring_markers6(MT)]
    MAP = map4(MT, teams=T6, aria='Small map with PST, EST, BRT, GMT, CET and IST slices lifted.')
    best = best6(c, [('up', '10:00 AM ET', 'Everyone 7 AM–9 PM · 4 zones in work hours'), ('up', '10:15 AM ET', 'Same fit, 15 min later')])
    body = f'''<div style="min-height: 1000px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
{GLAND}
{header6(c)}
<section aria-label="Zones" style="display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 0 18px; border-radius: 999px; background: {c["card"]}; color: {MUTED}">{SEARCH}<label for="{uid}-add" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Add a time zone, city or country</label><input id="{uid}-add" placeholder="Add another zone, city or country" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 16px; font-weight: 800; color: {INK}"><span style="font-size: 13px; font-weight: 800">6 zones</span></div>
{zone_list(c, ZCHIPS6, max_h=100)}
</section>
<main style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<section aria-label="Timeline" style="flex: 999 1 760px; min-width: 0; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px"><h1 style="margin: 0; font-size: 34px; line-height: 1.1; font-weight: 900">10:00 AM ET works for all six</h1>
<button style="margin-left: auto; min-height: 46px; padding: 0 16px; border: 0; border-radius: 999px; background: {c["card"]}; color: {INK}; font-weight: 900; font-size: 15px">Mon 7 Dec ▾</button>
<button style="min-height: 46px; padding: 0 16px; border: 0; border-radius: 999px; background: {c["card"]}; color: {INK}; font-weight: 900; font-size: 15px">15 min ▾</button></div>
<div style="overflow-x: auto; padding: 14px 18px 8px; border-radius: 32px; background: {c["card"]}">{BARS}</div>
<div style="display: flex; justify-content: flex-end">{sky_legend(dict(label=MUTED), 340)}</div>
</section>
<aside style="flex: 1 1 360px; min-width: 0; display: flex; flex-direction: column; gap: 18px">
{best}
<div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap"><label for="{uid}-time" style="flex: 1; min-width: 150px; font-size: 14px; font-weight: 900">Already have a time? Check it</label><input id="{uid}-time" type="time" value="10:00" style="min-height: 46px; padding: 0 12px; border: 0; border-radius: 16px; background: {c["card"]}; font: inherit; font-weight: 900; color: {INK}; color-scheme: {c["scheme"]}"></div>
<section aria-label="Map" style="position: relative; padding: 10px; border-radius: 32px; background: {c["card"]}">
<button style="position: absolute; top: 14px; right: 14px; display: flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border: 0; border-radius: 999px; background: {c["card2"]}; color: {INK}; font-weight: 900; font-size: 13px">{EXPAND}Bigger map</button>
{MAP}</section>
</aside>
</main>
</div>'''
    write(name, page(title, 'family=Nunito:wght@600;700;800;900', body, 1440, 1000))


if __name__ == '__main__':
    t1()
    t2(DARK6, MAPD, 'LinedUp.dc.html', 'Time Finder — T2 · After Enter: lined up (dark)', 'tt2', 'rgba(255,255,255,0.14)')
    t2(LIGHT6, MAPL, 'LinedUpLight.dc.html', 'Time Finder — T2L · After Enter: lined up (light)', 'tt2l', None)
