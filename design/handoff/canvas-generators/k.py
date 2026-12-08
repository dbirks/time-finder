from mapgen3 import *

INK, MUTED, BLUE, LIGHT = '#1D3557', '#4A6283', '#3D7BD9', '#E4EDFA'
PH = LIGHT_PH
T = dict(id='K', hub=26, gutter_w=6, ph=PH, plate='#FFFFFF', ocean='#BCD6F2', land_fill='#FFFFFF', land_stroke=BLUE, big_fill='#FFFFFF', big_dash='1 7', big_w=3.2,
         night='#1D3166', night_op=(0.10, 0.08, 0.08, 0.10), gutter='#FFFFFF', rise='#E07A1F', set='#7A5BD0', team_tint=BLUE, team_stroke=INK, label=MUTED,
         badge_bg='#FFFFFF', badge_ring=INK, badge_ink=INK, lift=12, ink=INK, handle='#FFFFFF', handle_ring=INK, maxw=560, rim_labels=False)
MAP = chunky_map(T, 'PST, EST and IST slices are highlighted.')


def bigbar(width=1300):
    lw, rw = 190, 130
    span = width - lw - rw
    X = lambda h: lw + h / 24 * span
    rows = [('EST', 'Eastern', -5, '10:00 AM'), ('PST', 'Pacific', -8, '7:00 AM'), ('IST', 'India', 5.5, '8:30 PM')]
    top, rh, gap = 64, 46, 16
    height = top + len(rows) * (rh + gap) + 14
    o = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="Day bars for each team across Monday 7 December, midnight to midnight Eastern time, in half-hour blocks colored morning, work, evening and night. The meeting handle is at 10:00 AM Eastern; 10:00 to 10:30 works for everyone." style="width: 100%; height: auto; display: block">']
    for h in range(0, 25, 3):
        lab = {0: 'midnight', 12: 'noon', 24: 'midnight'}.get(h, local_label(h))
        o.append(f'<text x="{f(X(h))}" y="22" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{16 if h % 12 == 0 else 14}" font-weight="{900 if h % 12 == 0 else 700}" fill="{INK if h % 12 == 0 else MUTED}">{lab}</text>')
    for h in range(25):
        o.append(f'<line x1="{f(X(h))}" y1="34" x2="{f(X(h))}" y2="{44 if h % 3 == 0 else 40}" stroke="{MUTED}" stroke-width="{2 if h % 3 == 0 else 1}" stroke-linecap="round"/>')
    cw = span / 48
    for i, (code, name, off, local) in enumerate(rows):
        y = top + i * (rh + gap)
        o.append(f'<text x="18" y="{y + 20}" font-family="Nunito, sans-serif" font-size="20" font-weight="900" fill="{INK}">{code}</text>'
                 f'<text x="18" y="{y + 40}" font-family="Nunito, sans-serif" font-size="13" font-weight="700" fill="{MUTED}">{name} · UTC{"+" if off > 0 else "−"}{int(abs(off))}{":30" if abs(off) % 1 else ""}</text>')
        for c in range(48):
            hl = c / 2 + 5 + off
            o.append(f'<rect x="{f(X(c / 2) + 2)}" y="{y}" width="{f(cw - 4)}" height="{rh}" rx="10" fill="{PH[phase(hl)]}"/>')
        # local-clock ticks inside every 6 local hours
        for L in (0, 6, 12, 18):
            et = (L - 5 - off) % 24
            o.append(f'<text x="{f(X(et) + 4)}" y="{y + rh - 8}" font-family="Nunito, sans-serif" font-size="12" font-weight="900" fill="#FFFFFF" stroke="#1D3557" stroke-width="3" paint-order="stroke">{local_label(L)}</text>')
        o.append(f'<text x="{width - rw + 18}" y="{y + 30}" font-family="Nunito, sans-serif" font-size="20" font-weight="900" fill="{INK}">{local}</text>')
    o.append(f'<rect x="{f(X(10) - 4)}" y="{top - 10}" width="{f(X(10.5) - X(10) + 8)}" height="{height - top}" rx="14" fill="none" stroke="{INK}" stroke-width="3" stroke-dasharray="6 6"/>')
    o.append(f'<rect x="{f(X(10) - 2)}" y="{top - 14}" width="{f(X(10.25) - X(10) + 4)}" height="{height - top + 6}" rx="7" fill="#FFFFFF" fill-opacity="0.55" stroke="{INK}" stroke-width="3"/>')
    hx = (X(10) + X(10.25)) / 2
    o.append(f'<circle cx="{f(hx)}" cy="{top - 22}" r="17" fill="{INK}"/><path d="M{f(hx - 5)} {top - 27}v10M{f(hx + 5)} {top - 27}v10" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>')
    o.append('</svg>')
    return ''.join(o)


QUICK = [('PST', True), ('MST', False), ('CST', False), ('EST', True), ('GMT', False), ('CET', False), ('IST', True), ('SGT', False), ('JST', False), ('AEST', False)]
quick = ''.join(f'<button aria-pressed="{"true" if on else "false"}" style="min-height: 48px; border: 0; border-radius: 18px; font: inherit; font-weight: 900; font-size: 15px; {"background: " + INK + "; color: #FFFFFF" if on else "background: " + LIGHT + "; color: " + INK}">{c}</button>' for c, on in QUICK)

body = f'''<div style="min-height: 1200px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {LIGHT}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 20px">
<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 22px">{blob_logo()}Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 4px; padding: 5px; border-radius: 999px; background: #FFFFFF; box-shadow: 0 5px 0 #CFDDF3; margin-left: auto">{nav()}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch to dark theme" style="width: 50px; height: 50px; border: 0; border-radius: 20px; background: #FFFFFF; box-shadow: 0 5px 0 #CFDDF3; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 50px; height: 50px; border: 0; border-radius: 20px; background: #FFFFFF; box-shadow: 0 5px 0 #CFDDF3; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<section aria-label="Day bars" style="box-sizing: border-box; padding: 24px 28px; border-radius: 44px; background: #FFFFFF; box-shadow: 0 6px 0 #CFDDF3; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px"><h1 style="margin: 0; font-size: 28px; font-weight: 900">Mon 7 Dec · drag to pick a time</h1>
<span style="padding: 4px 12px; border-radius: 999px; background: #FCE2C6; color: #6B3A06; font-size: 13px; font-weight: 900">No common work hours</span>
<label for="tfk-time" style="margin-left: auto; font-size: 14px; font-weight: 800">Start (ET)</label><input id="tfk-time" type="time" value="10:00" style="min-height: 46px; padding: 0 12px; border: 0; border-radius: 16px; background: {LIGHT}; font: inherit; font-size: 16px; font-weight: 900; color: {INK}"></div>
<div style="overflow-x: auto">{bigbar()}</div>
<div style="display: flex; flex-wrap: wrap; gap: 18px; align-items: center; font-size: 13px; font-weight: 800; color: #33496B">{legend3(T)}<span style="margin-left: auto">10:00–10:30 ET is the only stretch with nobody at night. 10:00 and 10:15 tie.</span></div>
</section>
<main style="display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start">
<section aria-label="Polar view" style="flex: 1 1 520px; min-width: 0; box-sizing: border-box; padding: 20px; border-radius: 44px; background: #FFFFFF; box-shadow: 0 6px 0 #CFDDF3">{MAP}</section>
<aside style="flex: 1 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 16px">
<div style="padding: 20px; border-radius: 36px; background: #FFFFFF; box-shadow: 0 6px 0 #CFDDF3; display: flex; flex-direction: column; gap: 12px">
<label for="tfk-add" style="font-size: 17px; font-weight: 900">Add zones fast</label>
<div style="display: flex; align-items: center; gap: 10px; min-height: 58px; padding: 0 8px 0 18px; border-radius: 22px; background: {LIGHT}; color: {MUTED}">{SEARCH}<input id="tfk-add" placeholder="Type EST, IST, Berlin… then Enter" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 16px; font-weight: 800; color: {INK}"></div>
<div style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px">{quick}</div>
<p style="margin: 0; font-size: 13px; font-weight: 700; color: {MUTED}">Tap to toggle a whole slice. Codes are matched to a real zone for today's date; IST means India here.</p>
</div>
<div style="padding: 20px; border-radius: 36px; background: {INK}; color: #FFFFFF; display: flex; flex-direction: column; gap: 10px">
<div style="font-size: 20px; font-weight: 900">10:00–10:15 AM ET</div>
<div style="font-size: 14px; line-height: 1.5; color: #C9D8EC">PST is in its morning (7:00), EST at work (10:00), IST in its evening (8:30 PM). Nobody shares work hours today. Based on schedules, not calendars.</div>
<div style="display: flex; gap: 8px"><button style="flex: 1; min-height: 48px; border: 0; border-radius: 999px; background: #FFFFFF; color: {INK}; font-weight: 900; font-size: 15px">Copy summary</button><button style="flex: 1; min-height: 48px; border: 2px solid #FFFFFF; border-radius: 999px; background: transparent; color: #FFFFFF; font-weight: 900; font-size: 15px">Export .ics</button></div>
</div>
</aside>
</main>
</div>'''

write('DayBarFirst.dc.html', page('Time Finder — K · Day bar first', 'family=Nunito:wght@600;700;800;900', body, 1440, 1200))
