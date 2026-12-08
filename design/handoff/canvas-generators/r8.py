from t12 import *
from r7 import vivid

OUT = sys.argv[1]
c = DARK6
INK, MUTED = c['ink'], c['muted']
UTC = 15.0
TEAMS3 = [TEAMS4[0], TEAMS4[1], TEAMS4[2]]  # PST, EST, IST


def strip_svg(s):
    """Return the inner content of an <svg> string (drop the outer tag)."""
    a = s.index('>') + 1
    return s[a:s.rindex('</svg>')]


def rims(teams, sel=None, w=7):
    out = []
    for code, (l0, l1), off, name, city, local in teams:
        v = vivid(sky(UTC + off))
        out.append(f'<path d="{sector(l0, l1, 0, R)}" fill="none" stroke="{v}" stroke-width="{w + (2 if code == sel else 0)}" stroke-linejoin="round" stroke-linecap="round"/>')
    return ''.join(out)


def chips(teams, style='black', sel=None, r=0.68, fs0=15):
    out = []
    for code, (l0, l1), off, name, city, local in teams:
        mid = (l0 + l1) / 2
        x, y = pt(mid, R * r)
        lab = f'{code} {local.replace(":00", "").replace(" AM", "a").replace(" PM", "p")}'
        big = code == sel
        fs = fs0 * 22 / 15 if big else fs0
        w = 20 * fs / 15 + len(lab) * 8.4 * fs / 15
        h = 32 * fs / 15
        bg, ring, ink = ('#0D1530', '#FFFFFF', '#FFFFFF') if style == 'black' else ('#FFFFFF', '#0D1530', '#0D1530')
        out.append(f'<g><rect x="{f(x - w / 2)}" y="{f(y - h / 2)}" width="{f(w)}" height="{f(h)}" rx="{f(h / 2)}" fill="{bg}" stroke="{ring}" stroke-width="{3 if big else 2.5}"/>'
                   f'<text x="{f(x)}" y="{f(y + fs * 0.36)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{fs}" font-weight="900" fill="{ink}">{lab}</text></g>')
    return ''.join(out)


BASE = dict(MAPD, night_op=(0.16, 0.07, 0.07, 0.08), team_w=0.01, team='rgba(0,0,0,0)', badge_bg='rgba(0,0,0,0)', badge_ring='rgba(0,0,0,0)', badge_ink='rgba(0,0,0,0)', lift=0, big=())


# ---------------- board 1: slice highlight v2 -----------------------------------
def crop_map(mid, extras, vb, label):
    mt = dict(BASE, id=mid, rim_labels=False, extras=extras, maxw=2000, pad=80)
    s = map4(mt, teams=TEAMS3, aria=label)
    inner = strip_svg(s)
    return f'<svg viewBox="{vb}" role="img" aria-label="{label}" style="width: 100%; height: auto; display: block; border-radius: 24px">{inner}</svg>'


def board_highlight():
    vb = '20 150 420 420'
    panels = [
        ('A', 'Rim on the edge, black chips', 'Vivid rim sits exactly on the slice edge (where the white rim was), 7 px, rounded corners. Chips are solid navy with a white border, so they never clash with the rim colour.',
         crop_map('h1', [rims(TEAMS3), chips(TEAMS3, 'black')], vb, 'Added slices with vivid rims on their edges and black chips.')),
        ('B', 'Rim on the edge, white chips', 'Same rim; chips solid white with a navy border. Reads strongest on the dark ocean.',
         crop_map('h2', [rims(TEAMS3), chips(TEAMS3, 'white')], vb, 'Added slices with vivid rims and white chips.')),
        ('C', 'Selected: rim + bigger chip', 'When a zone is picked (tap its chip or row), its rim thickens to 9 px and its chip grows. Nothing lifts or dims.',
         crop_map('h3', [rims(TEAMS3, sel='EST'), chips(TEAMS3, 'black', sel='EST')], vb, 'Eastern selected: thicker rim and bigger chip.')),
    ]
    cards = ''.join(f'''<figure style="margin: 0; flex: 1 1 0; min-width: 0; padding: 16px; border-radius: 28px; background: {c["card"]}; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; align-items: center; gap: 10px"><span style="width: 40px; height: 40px; border-radius: 14px; background: {c["card2"]}; display: grid; place-items: center; font-weight: 900; font-size: 20px">{L}</span><span style="font-weight: 900; font-size: 18px">{t}</span></div>
{vis}<figcaption style="font-size: 14px; line-height: 1.45; font-weight: 700; color: {MUTED}">{n}</figcaption></figure>''' for L, t, n, vis in panels)
    body = f'''<div style="width: 1440px; height: 640px; box-sizing: border-box; padding: 36px 44px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
<div><h1 style="margin: 0; font-size: 30px; font-weight: 900">Slice highlight, take 2</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: {MUTED}">Your notes: vivid rim thickness, but on the edge where the white rim was, rounded corners; chips that don't fight the rim colour; selected = rim + bigger badge.</p></div>
<div style="display: flex; gap: 18px; align-items: stretch">{cards}</div>
</div>'''
    write('R8Highlight.dc.html', page('Time Finder — R8 · Slice highlight take 2', 'family=Nunito:wght@600;700;800;900', body, 1440, 640))


# ---------------- board 2: phone map ideas ------------------------------------
def phone(title, inner, note, tag=None):
    t = f'<span style="padding: 3px 10px; border-radius: 999px; background: #9CC2FF; color: #0D1530; font-size: 12px; font-weight: 900">{tag}</span>' if tag else ''
    return f'''<div style="flex: none; width: 390px; display: flex; flex-direction: column; gap: 14px">
<div style="display: flex; align-items: center; gap: 8px; color: {INK}"><span style="font-weight: 900; font-size: 19px">{title}</span>{t}</div>
<div style="width: 390px; height: 844px; box-sizing: border-box; border-radius: 52px; border: 10px solid #070B18; background: {c["bg"]}; overflow: hidden; display: flex; flex-direction: column; position: relative">{inner}</div>
<p style="margin: 0; font-size: 14px; line-height: 1.45; font-weight: 700; color: {MUTED}">{note}</p></div>'''


def ph_header():
    return f'<div style="padding: 16px 16px 8px; display: flex; align-items: center; gap: 8px">{blob_logo(*c["logo"])}<span style="font-weight: 900; font-size: 18px">Time Finder</span><button aria-label="Share link" style="margin-left: auto; width: 44px; height: 44px; border: 0; border-radius: 16px; background: {c["card"]}; color: {INK}; display: grid; place-items: center">{SHARE}</button><button aria-label="Settings" style="width: 44px; height: 44px; border: 0; border-radius: 16px; background: {c["card"]}; color: {INK}; display: grid; place-items: center">{SLIDERS}</button></div>'


def ph_search(ph='EST, Tokyo, India…'):
    return f'<div style="margin: 0 14px; display: flex; align-items: center; gap: 8px; min-height: 52px; padding: 0 16px; border-radius: 999px; background: {c["card"]}; box-shadow: inset 0 0 0 3px #9CC2FF; color: {MUTED}">{SEARCH}<span style="font-size: 16px; font-weight: 800">{ph}</span></div>'


def ph_chips(items=ZCHIPS6[:1] + [ZCHIPS6[0]]):
    return f'<div style="margin: 0 14px; display: flex; gap: 8px; overflow: hidden">{"".join(chip6(c, *z) for z in items)}</div>'


def disc(mid, teams, extras=(), pad=40, rim_labels=False, ring=True, codes=False):
    mt = dict(BASE, id=mid, rim_labels=rim_labels, rim=ring, pad=pad, maxw=420, extras=list(extras))
    if codes:
        mt['extras'] = [slice_codes(dict(mt, code_col='#AFC6F0', code_halo='#101B3E'), skip=tuple(int(round(o)) for _, _, o, *_ in teams))] + mt['extras']
    return map4(mt, teams=teams, aria='Map seen from above the North Pole with the added zones.')


def board_phones():
    one = [TEAMS4[1]]
    # current (ADR-0009 build): everything shrunk
    cur_map = disc('pc', one, [rims(one), chips(one)], pad=112, rim_labels=True, codes=True)
    cur = phone('Now (current build)', f'''{ph_header()}<div style="padding: 6px 14px; text-align: center"><div style="font-size: 26px; font-weight: 900; line-height: 1.1">Add everyone's time zones</div></div>{ph_search()}<div style="margin: 10px 14px">{chip6(c, "EST", -5, 10, "Eastern")}</div>
<div style="margin: 0 14px"><span style="display: inline-flex; min-height: 46px; padding: 0 18px; align-items: center; border-radius: 999px; background: #4A5A85; font-weight: 900">Find a time →</span></div>
<div style="padding: 10px 24px">{cur_map}</div>''', 'The whole desktop map shrunk to ~300 px: ring labels, codes and pills end up 4–6 px tall. Hard to read and hard to tap a 15° slice.')

    # M1 simple disc, edge to edge, tap -> sheet
    m1_ex = [rims(one, w=10), chips(one, sel=None, fs0=28, r=0.62)]
    lon = 135
    m1_ex.append(f'<path d="{sector(lon - 7.5, lon + 7.5, 0, R)}" fill="{vivid(sky(UTC + 9))}" fill-opacity="0.9" stroke="{vivid(sky(UTC + 9))}" stroke-width="10" stroke-linejoin="round"/>')
    m1_map = disc('p1', one, m1_ex, pad=8, ring=False).replace('viewBox="-8 -8 816 816"', 'viewBox="66 66 668 668"', 1)
    m1 = phone('1 · Simple disc', f'''{ph_header()}<div style="padding: 2px 16px 8px"><div style="font-size: 24px; font-weight: 900; line-height: 1.15">Add everyone's time zones</div></div>{ph_search()}<div style="margin: 10px 14px 0">{chip6(c, "EST", -5, 10, "Eastern")}</div>
<div style="margin: 6px -2px 0">{m1_map}</div>
<div style="position: absolute; left: 10px; right: 10px; bottom: 10px; padding: 16px 18px; border-radius: 30px; background: #FFFFFF; color: #0D1530; display: flex; align-items: center; gap: 12px; box-shadow: 0 -10px 30px rgba(0,0,0,0.35)">
<div style="flex: 1"><div style="font-size: 20px; font-weight: 900">JST · Tokyo</div><div style="font-size: 14px; font-weight: 700; color: #4A6283">12:00 AM Tue · UTC+9</div></div><span style="min-height: 48px; padding: 0 20px; display: inline-flex; align-items: center; border-radius: 999px; background: #0D1530; color: #FFFFFF; font-weight: 900">Add</span></div>''',
        'Edge-to-edge disc, no ring, no slice codes, no pills. Only added zones get a chip (big enough to read). Tapping a slice fills it and opens a bottom card with the code, city and local time, plus Add.', 'best guess')

    # M2 spin dial: half disc, rotated so the chosen slice is at the top, big codes
    rot = -180 + (-120)  # bring PST (lon -120) to the top
    mt = dict(BASE, id='p2', rim_labels=False, rim=True, pad=60, maxw=2000, extras=[])
    inner = strip_svg(map4(mt, teams=[TEAMS4[1]], aria=''))
    labels = []
    for k in range(-12, 12):
        if k == -5:
            continue
        lonk = 15 * k
        ang_screen = math.radians(90 - lonk + rot)
        x, y = C + (R - 40) * math.cos(ang_screen), C + (R - 40) * math.sin(ang_screen)
        if y > C - 40:
            continue
        rep = CODES.get(k, '')
        top = k == -8
        labels.append(f'<text x="{f(x)}" y="{f(y + 8)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="{30 if top else 22}" font-weight="900" fill="{"#FFFFFF" if top else "#AFC6F0"}" stroke="#101B3E" stroke-width="5" paint-order="stroke">{rep}</text>')
    pointer = f'<path d="M{C - 16} {C - R - 70} L{C + 16} {C - R - 70} L{C} {C - R - 42} Z" fill="#FFFFFF"/>'
    est_ang = math.radians(90 - (-75) + rot)
    ex, ey = C + R * 0.62 * math.cos(est_ang), C + R * 0.62 * math.sin(est_ang)
    estchip = f'<g><rect x="{f(ex - 70)}" y="{f(ey - 24)}" width="140" height="48" rx="24" fill="#0D1530" stroke="#FFFFFF" stroke-width="3"/><text x="{f(ex)}" y="{f(ey + 9)}" text-anchor="middle" font-family="Nunito, sans-serif" font-size="26" font-weight="900" fill="#FFFFFF">EST 10a</text></g>'
    dial = f'<svg viewBox="{C - 330} {C - R - 80} 660 400" role="img" aria-label="A dial showing the top of the map; PST is under the pointer." style="width: 100%; height: auto; display: block"><g transform="rotate({rot} {C} {C})">{inner}</g>{"".join(labels)}{pointer}{estchip}</svg>'
    m2 = phone('2 · Spin dial', f'''{ph_header()}<div style="padding: 2px 16px 8px"><div style="font-size: 24px; font-weight: 900; line-height: 1.15">Add everyone's time zones</div></div>{ph_search()}<div style="margin: 10px 14px 0">{chip6(c, "EST", -5, 10, "Eastern")}</div>
<div style="margin-top: 20px; text-align: center"><div style="font-size: 30px; font-weight: 900">PST</div><div style="font-size: 15px; font-weight: 700; color: {MUTED}">Los Angeles · 7:00 AM · UTC−8</div></div>
<div style="margin: 8px -4px 0">{dial}</div>
<div style="display: flex; gap: 10px; justify-content: center; margin-top: 6px"><span style="width: 52px; height: 52px; border-radius: 999px; background: {c["card"]}; display: grid; place-items: center; font-size: 22px; font-weight: 900">‹</span><span style="min-height: 52px; padding: 0 26px; display: inline-flex; align-items: center; border-radius: 999px; background: #FFFFFF; color: #0D1530; font-weight: 900; font-size: 17px">Add PST</span><span style="width: 52px; height: 52px; border-radius: 999px; background: {c["card"]}; display: grid; place-items: center; font-size: 22px; font-weight: 900">›</span></div>''',
        'The map becomes a big dial; only the top half shows, so codes are 18–24 px. Swipe sideways (or ‹ ›) to spin a slice under the pointer, then Add. Playful, thumb-friendly, but slower than search.')

    # M3 zone ribbon: no geography
    def card(k, code, city, hh, on=False):
        col = sky(UTC + k)
        return (f'<div style="flex: none; width: 112px; border-radius: 22px; overflow: hidden; background: {c["card"]}; {"box-shadow: inset 0 0 0 3px " + vivid(col) if on else ""}">'
                f'<div style="height: 52px; background: {col}; display: grid; place-items: center">{zone_glyph(k, 36, fg="#FFFFFF", bg="rgba(13,21,48,0.35)", land="#101B3E", ring="rgba(0,0,0,0)")}</div>'
                f'<div style="padding: 8px 10px 10px"><div style="font-weight: 900; font-size: 18px">{code}</div><div style="font-size: 12px; font-weight: 700; color: {MUTED}">{city}</div><div style="font-size: 14px; font-weight: 900; margin-top: 2px">{hh}</div></div></div>')
    rib1 = ''.join(card(k, code, city, hh, on) for k, code, city, hh, on in [(-8, 'PST', 'Los Angeles', '7:00a', False), (-7, 'MST', 'Denver', '8:00a', False), (-6, 'CST', 'Chicago', '9:00a', False), (-5, 'EST', 'New York', '10:00a', True)])
    rib2 = ''.join(card(k, code, city, hh, on) for k, code, city, hh, on in [(0, 'GMT', 'London', '3:00p', False), (1, 'CET', 'Berlin', '4:00p', False), (2, 'EET', 'Athens', '5:00p', False), (5.5, 'IST', 'Kolkata', '8:30p', False)])
    rib3 = ''.join(card(k, code, city, hh, on) for k, code, city, hh, on in [(8, 'SGT', 'Singapore', '11:00p', False), (9, 'JST', 'Tokyo', '12:00a', False), (11, 'AEDT', 'Sydney', '2:00a', False), (12, 'NZDT', 'Auckland', '4:00a', False)])
    m3 = phone('3 · Zone ribbon', f'''{ph_header()}<div style="padding: 2px 16px 8px"><div style="font-size: 24px; font-weight: 900; line-height: 1.15">Add everyone's time zones</div></div>{ph_search()}<div style="margin: 10px 14px 0">{chip6(c, "EST", -5, 10, "Eastern")}</div>
<div style="margin: 18px 16px 8px; font-size: 14px; font-weight: 900; color: {MUTED}">AMERICAS</div><div style="display: flex; gap: 10px; padding: 0 14px; overflow: hidden">{rib1}</div>
<div style="margin: 16px 16px 8px; font-size: 14px; font-weight: 900; color: {MUTED}">EUROPE, AFRICA, ASIA</div><div style="display: flex; gap: 10px; padding: 0 14px; overflow: hidden">{rib2}</div>
<div style="margin: 16px 16px 8px; font-size: 14px; font-weight: 900; color: {MUTED}">ASIA PACIFIC</div><div style="display: flex; gap: 10px; padding: 0 14px; overflow: hidden">{rib3}</div>''',
        'No map at all on the add screen: three swipeable rows of zone cards, each tinted with its sky right now, with a mini globe showing where it is. Fast to tap; the map lives on the results screen.')

    # M4 answer first, map as a header band
    m4map = disc('p4', TEAMS3, [rims(TEAMS3, w=9), chips(TEAMS3, fs0=26, r=0.6)], pad=8, ring=True)
    BT = dict(id='p4b', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', hi='#FFFFFF', hi_ink='#0D1530', card=c['card'], block_stroke='rgba(255,255,255,0.14)')
    bars = daybar6(BT, rows=ROWS3, width=520, rowh=40, gap=8, labelw=60, endw=8, fs=1.35, step=6, sub=False, per_hour=True, marks=(7, 19), everyone_label='All')
    m4 = phone('4 · Map as a banner', f'''{ph_header()}
<div style="position: relative; height: 230px; overflow: hidden; margin: 0 0 8px"><div style="position: absolute; left: -15px; right: -15px; top: -95px">{m4map}</div>
<div style="position: absolute; inset: auto 0 0 0; height: 70px; background: linear-gradient(rgba(13,21,48,0), {c["bg"]})"></div>
<span style="position: absolute; right: 14px; bottom: 12px; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 999px; background: {c["card"]}; font-weight: 900; font-size: 13px">{EXPAND}Open map</span></div>
<div style="padding: 0 16px; font-size: 24px; font-weight: 900; line-height: 1.15">10:00 AM EST works for everyone</div>
<div style="margin: 10px 12px; padding: 8px 6px; border-radius: 24px; background: {c["card"]}">{bars}</div>''',
        'Results screen: the map is a cropped banner across the top (the northern ring, where most people are), big chips, and tapping it opens the full-screen sheet from ADR-0009. Answer and bars stay above the fold.')
    body = f'''<div style="width: 2240px; height: 1080px; box-sizing: border-box; padding: 40px 48px; background: #0A1128; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 20px">
{GLAND}
<div><h1 style="margin: 0; font-size: 32px; font-weight: 900">Phone: rethinking the map</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: {MUTED}">The desktop map shrunk to a phone is too small to read or tap. Four simpler ways to show it, next to today's build.</p></div>
<div style="display: flex; gap: 40px; align-items: flex-start">{cur}{m1}{m2}{m3}{m4}</div>
</div>'''
    write('R8Phone.dc.html', page('Time Finder — R8 · Phone map ideas', 'family=Nunito:wght@600;700;800;900', body, 2240, 1080))


# ---------------- board 3: share link ------------------------------------------
def board_share():
    url = 'time-finder.pig.workers.dev/app?zones=America/New_York,America/Los_Angeles,Asia/Kolkata&date=2026-12-07&len=30'
    url2 = url + '&at=10:00'
    def field(lbl, val):
        return f'<div style="display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 16px; background: {c["card2"]}"><span style="width: 70px; font-size: 13px; font-weight: 800; color: {MUTED}">{lbl}</span><span style="font-weight: 900">{val}</span></div>'
    TIMEF = field('Time', 'not included <span style="font-weight: 700; color: ' + MUTED + '">· add 10:00 AM EST</span>')
    pop = f'''<div style="width: 520px; padding: 22px; border-radius: 28px; background: {c["card"]}; box-shadow: 0 20px 50px rgba(0,0,0,0.45); display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; align-items: center; gap: 10px"><span style="font-size: 20px; font-weight: 900">Share these zones</span><span style="margin-left: auto; font-size: 13px; font-weight: 700; color: {MUTED}">No time picked yet</span></div>
<div style="font-size: 14px; font-weight: 700; color: {MUTED}">Anyone with the link sees the same zones and date and can try times themselves. Nothing is stored on a server.</div>
{field("Zones", "EST New York · PST Los Angeles · IST Kolkata")}{field("Date", "Mon 7 Dec 2026 · 30 min")}{TIMEF}
<div style="padding: 12px 14px; border-radius: 16px; background: #0A1128; font-family: ui-monospace, Menlo, monospace; font-size: 13px; line-height: 1.5; color: #C9DBFF; word-break: break-all">{url}</div>
<div style="display: flex; gap: 8px"><span style="flex: 1; min-height: 48px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; border-radius: 999px; background: #FFFFFF; color: #0D1530; font-weight: 900">{SHARE}Copy link</span><span style="min-height: 48px; padding: 0 18px; display: inline-flex; align-items: center; border-radius: 999px; border: 2px solid #FFFFFF; font-weight: 900">Include 10:00 AM</span></div></div>'''
    header = f'''<div style="display: flex; align-items: center; gap: 12px; padding: 14px 18px; border-radius: 24px; background: {c["bg"]}; border: 1px solid {c["line"]}">{blob_logo(*c["logo"])}<span style="font-weight: 900; font-size: 20px">Time Finder</span>
<span style="margin-left: auto; display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 18px; border-radius: 999px; background: #FFFFFF; color: #0D1530; font-weight: 900">{SHARE}Share</span><span style="width: 46px; height: 46px; border-radius: 18px; background: {c["card"]}; display: grid; place-items: center">{MOON}</span><span style="width: 46px; height: 46px; border-radius: 18px; background: {c["card"]}; display: grid; place-items: center">{SLIDERS}</span></div>'''
    banner = f'''<div style="display: flex; align-items: center; gap: 12px; padding: 14px 18px; border-radius: 22px; background: #1B2A55; box-shadow: inset 0 0 0 2px #9CC2FF">{SHARE}<div style="flex: 1"><div style="font-weight: 900">Opened from a shared link</div><div style="font-size: 13px; font-weight: 700; color: {MUTED}">3 zones · Mon 7 Dec · no time picked. Edit freely: it's your copy now.</div></div><span style="min-height: 40px; padding: 0 14px; display: inline-flex; align-items: center; border-radius: 999px; background: {c["card"]}; font-weight: 900; font-size: 13px">Dismiss</span></div>'''
    rules = ''.join(f'<li style="padding: 3px 0">{x}</li>' for x in [
        '<b>Readable parameters</b>: <code>zones</code> (IANA ids, in order; first is the reference), <code>date</code> (YYYY-MM-DD in the reference zone), <code>len</code> (minutes), optional <code>at</code> (HH:MM in the reference zone).',
        'Works before a time is picked: zones + date is enough to say “team, when works?”.',
        'Opening a link fills the app and shows a dismissible banner. Nothing is fetched or stored; the link itself is the data.',
        'Invalid or unknown zones are dropped with a toast; a future version number would be added as <code>v=1</code> only if the format changes.',
        'Spec note: TECHNICAL_SPEC prefers the fragment (<code>#zones=…</code>) so the data is not sent to the server; the same names work after <code>#</code>.'])
    body = f'''<div style="width: 1440px; height: 900px; box-sizing: border-box; padding: 36px 44px; background: #0A1128; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
<div><h1 style="margin: 0; font-size: 30px; font-weight: 900">Share link (Q6 → C, link in the header)</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: {MUTED}">Shareable as soon as zones are in; the time is optional. Plain, editable URL.</p></div>
<div style="display: flex; gap: 32px; align-items: flex-start">
<div style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 16px">{header}<div style="align-self: flex-end">{pop}</div></div>
<div style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 16px"><div style="font-size: 18px; font-weight: 900">Someone opens it</div>{banner}
<div style="font-size: 18px; font-weight: 900; margin-top: 8px">Rules</div><ul style="margin: 0; padding-left: 22px; font-size: 14px; line-height: 1.55; font-weight: 700; color: #C3D1EA">{rules}</ul>
<div style="padding: 12px 14px; border-radius: 16px; background: {c["card"]}; font-family: ui-monospace, Menlo, monospace; font-size: 13px; line-height: 1.5; color: #C9DBFF; word-break: break-all">{url2}</div></div>
</div></div>'''
    write('R8Share.dc.html', page('Time Finder — R8 · Share link', 'family=Nunito:wght@600;700;800;900', body, 1440, 900))


# ---------------- board 4: bars density ---------------------------------------
def board_density():
    BT = dict(id='dd1', ink=INK, label=MUTED, handle='#FFFFFF', handle_ink='#0D1530', empty='#22315F', hi='#FFFFFF', hi_ink='#0D1530', card=c['card'], block_stroke='rgba(255,255,255,0.14)')
    hours = daybar6(BT, rows=ROWS3, width=1000, rowh=44, gap=10, labelw=130, endw=110, per_hour=True)
    BT2 = dict(BT, id='dd2')
    halves = daybar6(BT2, rows=ROWS3, width=1000, rowh=44, gap=10, labelw=130, endw=110, per_hour=False)
    seg = lambda on: f'''<div role="radiogroup" aria-label="Block size" style="display: inline-flex; padding: 4px; border-radius: 999px; background: {c["card"]}">{"".join(f'<span role="radio" aria-checked="{"true" if o == on else "false"}" style="min-height: 40px; padding: 0 16px; display: inline-flex; align-items: center; border-radius: 999px; font-weight: 900; font-size: 14px; {"background: #FFFFFF; color: #0D1530" if o == on else ""}">{o}</span>' for o in ("Hours", "Half hours"))}</div>'''
    body = f'''<div style="width: 1440px; height: 900px; box-sizing: border-box; padding: 36px 44px; background: {c["bg"]}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 16px">
<div><h1 style="margin: 0; font-size: 30px; font-weight: 900">Day bars: hours by default, half hours on request (desktop)</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: {MUTED}">Q3 → A. A small toggle beside the bars on desktop. Phones always show hours and the handle snaps to the hour; 30 minutes rarely makes or breaks a meeting.</p></div>
<div style="display: flex; align-items: center; gap: 12px"><span style="font-size: 15px; font-weight: 800; color: {MUTED}">Blocks</span>{seg("Hours")}</div>
<div style="padding: 12px 16px 6px; border-radius: 30px; background: {c["card"]}">{hours}</div>
<div style="display: flex; align-items: center; gap: 12px; margin-top: 6px"><span style="font-size: 15px; font-weight: 800; color: {MUTED}">Blocks</span>{seg("Half hours")}</div>
<div style="padding: 12px 16px 6px; border-radius: 30px; background: {c["card"]}">{halves}</div>
</div>'''
    write('R8Density.dc.html', page('Time Finder — R8 · Day bar density', 'family=Nunito:wght@600;700;800;900', body, 1440, 900))


if __name__ == '__main__':
    board_highlight(); board_phones(); board_share(); board_density()
