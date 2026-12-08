from mapgen4 import *

P = sys.argv[1]

DARK = dict(bg='#0D1530', card='#16224A', card2='#1D2B5A', ink='#EAF1FF', muted='#A8B8D8', line='#2A3A6E', accent='#9CC2FF',
            btn_bg='#EAF1FF', btn_ink='#0D1530', chip='#22315F', good_bg='#1B3B2A', good_ink='#8FE3A6', logo=('#2C4A8A', '#EAF1FF', '#9CC2FF'),
            nav_on='background: #EAF1FF; color: #0D1530', nav_off='background: transparent; color: #C3D1EA', scheme='dark')
LIGHTT = dict(bg='#E8F1FB', card='#FFFFFF', card2='#F2F7FD', ink='#1D3557', muted='#4A6283', line='#D2E2F4', accent='#3D7BD9',
              btn_bg='#1D3557', btn_ink='#FFFFFF', chip='#E8F1FB', good_bg='#DDF3E2', good_ink='#0F5A24', logo=('#CFE3FA', '#1D3557', '#3D7BD9'),
              nav_on='background: #1D3557; color: #FFFFFF', nav_off='background: transparent; color: #33496B', scheme='light')

MAPDARK = dict(id='M', ocean='#13204A', tint=0.55, land='#2C4A8A', coast='#9CC2FF', night='#020616', night_op=(0.34, 0.16, 0.16, 0.22), gutter='#0D1530',
               team='#FFFFFF', badge_bg='#0D1530', badge_ring='#FFFFFF', badge_ink='#FFFFFF', notch='#0D1530', label='#A8B8D8', label_strong='#FFFFFF',
               lift=14, big_col='#D6E6FF', shadow='#000000', shadow_op=0.55, maxw=900, pad=74)
MAPLIGHT = dict(id='N', ocean='#DCEAF8', tint=0.5, land='#FFFFFF', coast='#3D7BD9', night='#1D3166', night_op=(0.16, 0.10, 0.10, 0.14), gutter='#E8F1FB',
                team='#1D3557', badge_bg='#FFFFFF', badge_ring='#1D3557', badge_ink='#1D3557', notch='#E8F1FB', label='#4A6283', label_strong='#1D3557',
                lift=14, maxw=900, pad=74)


def zones_card(c, uid):
    def chip(code, local_h, name):
        return (f'<span style="display: inline-flex; align-items: center; gap: 8px; min-height: 42px; padding: 0 6px 0 12px; border-radius: 999px; background: {c["chip"]}; font-weight: 900; font-size: 15px">'
                f'<span style="width: 14px; height: 14px; border-radius: 999px; background: {sky(local_h)}; box-shadow: 0 0 0 2px {c["card"]}"></span>{code}'
                f'<button aria-label="Remove {name}" style="width: 30px; height: 30px; border: 0; border-radius: 999px; background: {c["card"]}; color: {c["ink"]}; font-size: 16px; line-height: 1">×</button></span>')
    return f'''<div style="padding: 18px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column; gap: 12px">
<label for="{uid}-add" style="font-size: 16px; font-weight: 900">Who's meeting?</label>
<div style="display: flex; flex-wrap: wrap; gap: 8px">{chip("PST", 7, "Pacific")}{chip("EST", 10, "Eastern")}{chip("IST", 20.5, "India")}</div>
<div style="display: flex; align-items: center; gap: 8px; min-height: 52px; padding: 0 14px; border-radius: 18px; background: {c["card2"]}; box-shadow: inset 0 0 0 2px {c["line"]}; color: {c["muted"]}">{SEARCH}<input id="{uid}-add" placeholder="Code or city, then Enter" style="flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px; font-weight: 800; color: {c["ink"]}"></div>
<p style="margin: 0; font-size: 12px; font-weight: 700; color: {c["muted"]}">IST read as India (+5:30), not Irish or Israel. <button style="border: 0; background: none; padding: 0; font: inherit; color: {c["ink"]}; text-decoration: underline">Change</button></p>
</div>'''


def teams_card(c):
    def row(code, name, local, h, word):
        return (f'<div style="display: flex; align-items: center; gap: 12px; padding: 8px 0">'
                f'<span style="width: 40px; height: 40px; border-radius: 14px; background: {sky(h)}; flex: none"></span>'
                f'<span style="flex: 1; min-width: 0"><span style="display: block; font-weight: 900; font-size: 15px">{code} <span style="font-weight: 700; color: {c["muted"]}">{name}</span></span><span style="display: block; font-size: 12px; font-weight: 700; color: {c["muted"]}">{word}</span></span>'
                f'<span style="font-weight: 900; font-size: 17px">{local}</span></div>')
    return f'''<div style="padding: 14px 18px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column">
<h2 style="margin: 0 0 4px; font-size: 14px; font-weight: 900; color: {c["muted"]}">At 10:00 AM ET</h2>
{row("PST", "Pacific", "7:00 AM", 7, "Sunrise, early start")}{row("EST", "Eastern", "10:00 AM", 10, "Mid-morning")}{row("IST", "India", "8:30 PM", 20.5, "After dusk")}
</div>'''


def best_card(c, uid):
    def opt(rank, t, sub, sel):
        sty = f'background: {GOOD}; color: #FFFFFF' if sel else f'background: {c["card2"]}; color: {c["ink"]}'
        return (f'<button{" aria-pressed=\"true\"" if sel else ""} style="display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 10px 14px; border: 0; border-radius: 20px; text-align: left; {sty}">'
                f'<span style="font-weight: 900; font-size: 14px; opacity: 0.85">#{rank}</span><span style="flex: 1"><span style="display: block; font-weight: 900; font-size: 18px">{t}</span>'
                f'<span style="display: block; font-size: 12px; font-weight: 700; opacity: 0.9">{sub}</span></span></button>')
    return f'''<div style="padding: 18px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column; gap: 10px">
<h2 style="margin: 0; font-size: 16px; font-weight: 900">Best times</h2>
{opt(1, "10:00–10:15 AM ET", "New York in work hours, others 7 AM–9 PM", True)}{opt(2, "10:15–10:30 AM ET", "Same fit, 15 min later", False)}{opt(3, "8:30–8:45 PM ET", "Nobody in work hours · India Tue 7:00 AM", False)}
<p style="margin: 0; font-size: 13px; line-height: 1.45; font-weight: 700; color: {c["muted"]}">No time sits inside everyone's work hours. Two windows keep every team out of night: 10:00–10:30 AM and 8:30–9:00 PM ET.</p>
<div style="display: flex; gap: 8px"><button style="flex: 1; min-height: 46px; border: 0; border-radius: 999px; background: {c["btn_bg"]}; color: {c["btn_ink"]}; font-weight: 900; font-size: 14px">Copy</button><button style="flex: 1; min-height: 46px; border: 2px solid {c["ink"]}; border-radius: 999px; background: transparent; color: {c["ink"]}; font-weight: 900; font-size: 14px">.ics</button></div>
</div>'''


def check_card(c, uid):
    return f'''<div style="padding: 16px 18px; border-radius: 28px; background: {c["card"]}; display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
<label for="{uid}-time" style="flex: 1; min-width: 140px; font-size: 14px; font-weight: 900">Or check a time</label>
<input id="{uid}-time" type="time" value="10:00" style="min-height: 46px; padding: 0 12px; border: 0; border-radius: 16px; background: {c["card2"]}; font: inherit; font-weight: 900; color: {c["ink"]}; color-scheme: {c["scheme"]}">
</div>'''


def header(c):
    return f'''<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 22px">{blob_logo(*c["logo"])}Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 4px; padding: 5px; border-radius: 999px; background: {c["card"]}; margin-left: auto">{nav(on=c["nav_on"], off=c["nav_off"])}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch theme" style="width: 50px; height: 50px; border: 0; border-radius: 20px; background: {c["card"]}; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 50px; height: 50px; border: 0; border-radius: 20px; background: {c["card"]}; display: grid; place-items: center">{SLIDERS}</button></div>
</header>'''


def headline(c):
    return f'''<div style="display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center">
<span style="display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px; background: {c["good_bg"]}; color: {c["good_ink"]}; font-size: 13px; font-weight: 900"><span style="width: 10px; height: 10px; border-radius: 999px; background: {GOOD}"></span>Works for everyone</span>
<h1 style="margin: 0; font-size: 36px; line-height: 1.1; font-weight: 900">10:00 AM ET, Mon 7 Dec</h1>
<p style="margin: 0; font-size: 15px; font-weight: 700; color: {c["muted"]}">Sunrise in LA, mid-morning in New York, after dusk in Kolkata</p>
</div>'''


def daybar_section(c, t, uid, title='Mon 7 Dec, midnight to midnight ET'):
    return f'''<section aria-label="Day bar" style="box-sizing: border-box; padding: 22px 26px; border-radius: 36px; background: {c["card"]}; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px"><h2 style="margin: 0; font-size: 20px; font-weight: 900">{title}</h2><span style="font-size: 14px; font-weight: 700; color: {c["muted"]}">Drag the handle · green means everyone can make it</span><span style="margin-left: auto">{sky_legend(dict(label=c["muted"]), 300)}</span></div>
<div style="overflow-x: auto">{daybar4(t)}</div>
</section>'''


def board(name, title, c, mt, bt, layout):
    uid = name[:2].lower()
    MAP = map4(mt, aria='PST, EST and IST slices are lifted and outlined.')
    if layout == 3:
        main = f'''<main style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<aside style="flex: 1 1 270px; min-width: 0; display: flex; flex-direction: column; gap: 16px">{zones_card(c, uid)}{teams_card(c)}</aside>
<section aria-label="Polar view" style="flex: 999 1 640px; min-width: 0; display: flex; flex-direction: column; gap: 14px">{headline(c)}{MAP}</section>
<aside style="flex: 1 1 290px; min-width: 0; display: flex; flex-direction: column; gap: 16px">{best_card(c, uid)}{check_card(c, uid)}</aside>
</main>'''
    else:
        main = f'''<main style="display: flex; flex-wrap: wrap; gap: 28px; align-items: flex-start">
<section aria-label="Polar view" style="flex: 999 1 720px; min-width: 0; display: flex; flex-direction: column; gap: 10px">{headline(c)}{MAP}</section>
<aside style="flex: 1 1 360px; min-width: 0; display: flex; flex-direction: column; gap: 16px">{zones_card(c, uid)}{best_card(c, uid)}{teams_card(c)}{check_card(c, uid)}</aside>
</main>'''
    body = f'''<div style="min-height: 1500px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: {c["bg"]}; color: {c["ink"]}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 22px">
{header(c)}
{main}
{daybar_section(c, bt, uid)}
</div>'''
    write(name, page(title, 'family=Nunito:wght@600;700;800;900', body, 1440, 1500))


if __name__ == '__main__':
    board('MoodyCenter.dc.html', 'Time Finder — M · Moody, map front and center', DARK, MAPDARK,
          dict(id='M', ink='#EAF1FF', label='#A8B8D8', handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', dark=True, block_stroke='rgba(255,255,255,0.14)'), 3)
    board('DaylightCenter.dc.html', 'Time Finder — N · Daylight, big map with side column', LIGHTT, MAPLIGHT,
          dict(id='N', ink='#1D3557', label='#4A6283', handle='#1D3557', handle_ink='#FFFFFF', empty='#E3EAF3'), 2)
