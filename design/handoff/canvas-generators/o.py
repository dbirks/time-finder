from mn import *

c = LIGHTT
INK, MUTED = c['ink'], c['muted']
AEDT = (157.5, 172.5)
la, lb = pt(AEDT[0], R), pt(AEDT[1], R)
bx, by = pt(165, R * 0.7)
extras = [f'<path d="{sector(AEDT[0], AEDT[1], 0, R)}" fill="#3D7BD9" fill-opacity="0.12" stroke="#3D7BD9" stroke-width="3.5" stroke-dasharray="8 7" stroke-linejoin="round"/>'
          f'<g><rect x="{f(bx - 50)}" y="{f(by - 16)}" width="100" height="32" rx="16" fill="#FFFFFF" stroke="#3D7BD9" stroke-width="2.5" stroke-dasharray="5 4"/>'
          f'<text x="{f(bx)}" y="{f(by + 5.5)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="15" font-weight="900" fill="#3D7BD9">AEDT?</text></g>']
MT = dict(MAPLIGHT, id='O', tint=0, lift=0, team='#1D3557', extras=extras, badge_code_only=True, sunmoon=False, rim_labels=True, maxw=860)
MAP = map4(MT, aria='No time chosen yet: the PST, EST and IST slices are outlined, and a dashed slice previews AEDT, UTC+11.')

ZQ = [('PST', -8, False), ('MST', -7, False), ('CST', -6, False), ('EST', -5, True), ('GMT', 0, False), ('CET', 1, False), ('IST', 5.5, True), ('SGT', 8, False), ('JST', 9, False), ('AEDT', 11, False)]


def glyph(off, on):
    lon = off * 15
    a = sector(lon - 7.5, lon + 7.5, 0, R)
    return (f'<svg width="38" height="38" viewBox="40 40 720 720" aria-hidden="true"><circle cx="400" cy="400" r="330" fill="{"#FFFFFF" if on else "#DCEAF8"}"/>'
            f'<use href="#gland" fill="{"#8DB4EA" if on else "#FFFFFF"}"/>'
            f'<path d="{a}" fill="{"#F5B45E" if on else "#3D7BD9"}" fill-opacity="{0.95 if on else 0.85}"/><circle cx="400" cy="400" r="330" fill="none" stroke="{"#FFFFFF" if on else "#1D3557"}" stroke-width="26"/></svg>')

quick = ''.join(
    f'<button aria-pressed="{"true" if on else "false"}" style="display: flex; flex-direction: column; align-items: center; gap: 4px; min-height: 86px; padding: 8px 4px; border: 0; border-radius: 20px; font: inherit; {"background: " + INK + "; color: #FFFFFF" if on else "background: #E8F1FB; color: " + INK}">'
    f'{glyph(off, on)}<span style="font-weight: 900; font-size: 14px">{code}</span><span style="font-size: 11px; font-weight: 700; opacity: 0.8">UTC{"+" if off >= 0 else "−"}{int(abs(off))}{":30" if abs(off) % 1 else ""}</span></button>'
    for code, off, on in ZQ)

chip = lambda code, h: (f'<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 6px 0 16px; border-radius: 999px; background: #E8F1FB; font-weight: 900; font-size: 18px">{code}'
                        f'<button aria-label="Remove {code}" style="width: 36px; height: 36px; border: 0; border-radius: 999px; background: #FFFFFF; color: {INK}; font-size: 18px">×</button></span>')

body = f'''<div style="min-height: 1300px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 24px">
<svg width="0" height="0" aria-hidden="true" style="position: absolute"><defs><path id="gland" d="{G['land4']}"/></defs></svg>
{header(c)}
<section aria-label="Add zones" style="display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center">
<h1 style="margin: 0; font-size: 40px; line-height: 1.1; font-weight: 900">Who's meeting?</h1>
<p style="margin: 0; font-size: 16px; font-weight: 700; color: {MUTED}">Type time zones or cities. No time needed yet; we'll find the times.</p>
<div style="position: relative; width: 100%; max-width: 760px; text-align: left">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-height: 72px; box-sizing: border-box; padding: 12px 16px; border-radius: 32px; background: #FFFFFF; box-shadow: 0 0 0 4px #3D7BD9, 0 10px 30px rgba(29,53,87,0.12)">
{chip("PST", 7)}{chip("EST", 10)}{chip("IST", 20.5)}
<label for="to-add" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Add a zone or city</label>
<input id="to-add" value="AEST" role="combobox" aria-expanded="true" aria-controls="to-list" style="flex: 1; min-width: 100px; min-height: 48px; border: 0; outline: 0; background: transparent; font: inherit; font-size: 22px; font-weight: 900; color: {INK}">
</div>
<ul id="to-list" role="listbox" aria-label="Matching zones" style="list-style: none; margin: 10px 0 0; padding: 8px; border-radius: 26px; background: #FFFFFF; box-shadow: 0 10px 30px rgba(29,53,87,0.12)">
<li role="option" aria-selected="true" style="display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 18px; background: #E8F1FB"><span style="font-weight: 900; font-size: 17px; width: 74px">AEDT</span><span style="flex: 1; font-size: 14px; font-weight: 700; color: {MUTED}">Sydney, Melbourne · UTC+11 · Sydney is on summer time on 7 Dec</span></li>
<li role="option" aria-selected="false" style="display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 18px"><span style="font-weight: 900; font-size: 17px; width: 74px">AEST</span><span style="flex: 1; font-size: 14px; font-weight: 700; color: {MUTED}">Brisbane · UTC+10 · no summer time</span></li>
</ul>
</div>
</section>
<main style="display: flex; flex-wrap: wrap; gap: 28px; align-items: flex-start">
<section aria-label="Where your zones are" style="flex: 999 1 640px; min-width: 0; display: flex; flex-direction: column; gap: 6px">{MAP}<p style="margin: 0; text-align: center; font-size: 13px; font-weight: 700; color: {MUTED}">Outlined slices are your zones. The ring shows what time it is there right now.</p></section>
<aside style="flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 16px">
<div style="padding: 18px; border-radius: 28px; background: #FFFFFF; display: flex; flex-direction: column; gap: 12px">
<h2 style="margin: 0; font-size: 16px; font-weight: 900">Quick zones</h2>
<p style="margin: 0; font-size: 13px; font-weight: 700; color: {MUTED}">Each little globe shows where that slice is.</p>
<div style="display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px">{quick}</div>
</div>
<div style="padding: 22px; border-radius: 28px; background: {INK}; color: #FFFFFF; display: flex; flex-direction: column; gap: 12px">
<div style="font-size: 20px; font-weight: 900">3 zones added</div>
<div style="font-size: 14px; line-height: 1.5; color: #C9D8EC">We'll search all of Mon 7 Dec in 15-minute steps and rank the times that keep everyone awake.</div>
<button style="min-height: 56px; border: 0; border-radius: 999px; background: {GOOD}; color: #FFFFFF; font-weight: 900; font-size: 17px">Find times</button>
<button style="min-height: 44px; border: 0; background: transparent; color: #FFFFFF; font-weight: 800; font-size: 14px; text-decoration: underline">I already have a time in mind</button>
</div>
</aside>
</main>
</div>'''

write('StartWithZones.dc.html', page('Time Finder — O · Start with zones', 'family=Nunito:wght@600;700;800;900', body, 1440, 1300))
