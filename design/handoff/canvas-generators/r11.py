"""Round 11 boards: what changed (screenshots), sky palette A vs B, gradient-wheel logo.
Run: PYTHONPATH=/home/claude/tfgen python3 r11.py /home/claude/tfdesign/project
"""
import math
from gen import page, write  # noqa
from r9 import figure, head, frame, CARD, MUTED

SKY_B = [(0, '#141B3D'), (4.5, '#1A2454'), (5.6, '#25356F'), (6.3, '#4C64A8'), (6.8, '#A9A2C9'), (7.3, '#F3D27C'), (8.3, '#F8E2A2'), (9.5, '#F1EBD3'), (10.4, '#DCE6F3'), (12, '#A9D3F2'), (14.5, '#9CCAEE'), (15.8, '#DCE3F1'), (16.6, '#F7D3A1'), (17.4, '#F4A462'), (18.1, '#E9725A'), (18.9, '#B4507F'), (19.8, '#6A4598'), (21, '#34307A'), (22.5, '#1B2150'), (24, '#141B3D')]
SKY_A = [(0, '#141B3D'), (4.5, '#1F275C'), (5.6, '#4A3B7A'), (6.4, '#C9607E'), (7, '#F08A5D'), (8, '#F7B871'), (9.3, '#FAD9A8'), (10.4, '#DCE6F3'), (12, '#A9D3F2'), (14.5, '#9CCAEE'), (15.8, '#DCE3F1'), (16.6, '#F7D3A1'), (17.4, '#F4A462'), (18.1, '#E9725A'), (18.9, '#B4507F'), (19.8, '#6A4598'), (21, '#34307A'), (22.5, '#1B2150'), (24, '#141B3D')]


def sky(h, stops=SKY_B):
    h %= 24
    for (h0, c0), (h1, c1) in zip(stops, stops[1:]):
        if h0 <= h <= h1:
            t = (h - h0) / (h1 - h0); a = [int(c0[i:i + 2], 16) for i in (1, 3, 5)]; b = [int(c1[i:i + 2], 16) for i in (1, 3, 5)]
            return '#' + ''.join(f'{round(x + (y - x) * t):02x}' for x, y in zip(a, b))
    return stops[0][1]


def wheel(px, ring=True, stops=SKY_B, dot=False):
    w = ''
    for i in range(96):
        a0, a1 = math.radians(180 + i * 3.75 - 0.3), math.radians(180 + (i + 1) * 3.75 + 0.3)
        w += f'<path d="M16 16L{16 + 15 * math.sin(a0):.2f} {16 - 15 * math.cos(a0):.2f}A15 15 0 0 1 {16 + 15 * math.sin(a1):.2f} {16 - 15 * math.cos(a1):.2f}Z" fill="{sky(i / 4 + 0.125, stops)}"/>'
    extra = '<circle cx="16" cy="16" r="15" fill="none" stroke="#EAF1FF" stroke-opacity=".9" stroke-width="1.4"/>' if ring else ''
    if dot: extra += '<circle cx="16" cy="16" r="3.4" fill="#0D1530" stroke="#EAF1FF" stroke-width="1.2"/>'
    return f'<svg width="{px}" height="{px}" viewBox="0 0 32 32" aria-hidden="true">{w}{extra}</svg>'


def strip(stops, label):
    cells = ''.join(f'<div style="flex: 1; height: 54px; background: {sky(h / 4 + 0.125, stops)}"></div>' for h in range(96))
    ticks = ''.join(f'<span style="position: absolute; left: {h / 24 * 100:.2f}%; transform: translateX(-50%); font-size: 13px; font-weight: 800; color: {MUTED}">{ {0: "12a", 6: "6a", 12: "noon", 18: "6p"}.get(h, "") }</span>' for h in (0, 6, 12, 18))
    return f'<div style="display: flex; flex-direction: column; gap: 6px"><b style="font-size: 17px">{label}</b><div style="display: flex; border-radius: 16px; overflow: hidden">{cells}</div><div style="position: relative; height: 18px">{ticks}</div></div>'


def board_now():
    shots = [('16-phone-seven-zones.png', '<b style="color:#EAF1FF">Seven zones.</b> No scrolling inside the tray: the chips that fit, then a "+3" chip.'),
             ('17-phone-all-zones-list.png', '<b style="color:#EAF1FF">Tap "+3".</b> Every zone in one list with × to remove; Done closes it.'),
             ('18-phone-no-great-time.png', '<b style="color:#EAF1FF">No great time.</b> "No great time. Least bad: around 8:00 PM PST", then how far outside 7 AM–9 PM, in hours. No per-zone list, no moon.'),
             ('19-phone-least-bad-list.png', '<b style="color:#EAF1FF">Least bad, grouped.</b> Starts within an hour of each other are one "Around 8:00 PM" row.'),
             ('09-phone-added.png', '<b style="color:#EAF1FF">Gradient-wheel logo</b>, and every chip\'s mini globe now shows its slice lit (IST included).')]
    figs = ''.join(figure(n, c, 270, alt=c.split('</b>')[0].split('>')[-1]) for n, c in shots)
    hover = figure('02-desktop-hover.png', '<b style="color:#EAF1FF">Desktop hover.</b> The label sits at a fixed spot just outside the hovered slice instead of following the mouse.', 520, box=(380, 240, 1060, 800), alt='Desktop hover label.')
    half = figure('05-desktop-half-hours.png', '<b style="color:#EAF1FF">Snapping.</b> Hours view moves by whole hours, half-hours view by half hours; the frame never straddles two blocks. Calendar opens on a click on the date; the length arrow sits further in.', 520, alt='Half-hour view.')
    body = head('Round 11 · clean-up from your notes', 'All in the prototype now. Also: smoother night shading (no stair steps), finer sky colours on the map, more space under the desktop title, × on the zone chips on the results screen.') + \
        f'<div style="display: flex; gap: 22px; align-items: flex-start">{figs}<div style="display: flex; flex-direction: column; gap: 22px">{hover}{half}</div></div>'
    write('R11Now.dc.html', page('Time Finder — R11 · Clean-up', 'family=Nunito:wght@600;700;800;900', frame(body, 2120, 900), 2120, 900))


def board_sky_logo():
    a = figure('20-phone-old-sky-palette.png', '<b style="color:#EAF1FF">A · round 10.</b> Dawn goes purple → rose → orange.', 250, alt='Old palette.')
    b = figure('09-phone-added.png', '<b style="color:#EAF1FF">B · your idea (prototype now).</b> Night → dark blue → soft lavender → yellow → day; evening keeps orange → purple.', 250, alt='New palette.')
    strips = strip(SKY_A, 'A · round 10 palette') + strip(SKY_B, 'B · sunrise in blue and yellow (prototype now)')
    logos = ''.join(f'<div style="display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 18px; border-radius: 24px; background: {CARD}"><div style="width: 120px; height: 120px; border-radius: 32px; background: #0D1530; display: grid; place-items: center">{wheel(96, r, st, d)}</div><div style="display: flex; gap: 10px; align-items: center">{wheel(32, r, st, d)}{wheel(20, r, st, d)}</div><span style="font-size: 14px; font-weight: 800; color: {MUTED}">{t}</span></div>'
                    for t, r, st, d in [('Wheel, B colours (now)', True, SKY_B, False), ('No rim', False, SKY_B, False), ('With centre dot', True, SKY_B, True), ('Wheel, A colours', True, SKY_A, False)])
    lock = ''.join(f'<div style="display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-radius: 18px; background: {bg}; color: {ink}">{wheel(30)}<span style="font-size: 21px; font-weight: 900; letter-spacing: -0.01em">Time Finder</span></div>' for bg, ink in [('#0D1530', '#EAF1FF'), ('#E8F1FB', '#1D3557')])
    body = head('Sky colours and the logo', 'You suggested a bluer, yellower sunrise and a logo that is just a wheel of our colours. Noon is at the top of the wheel, midnight at the bottom, mornings on the left.') + \
        f'''<div style="display: flex; gap: 28px; align-items: flex-start"><div style="display: flex; gap: 18px">{a}{b}</div>
<div style="flex: 1; display: flex; flex-direction: column; gap: 22px">{strips}<div style="display: flex; gap: 14px">{logos}</div><div style="display: flex; gap: 14px">{lock}</div></div></div>'''
    write('R11SkyLogo.dc.html', page('Time Finder — R11 · Sky and logo', 'family=Nunito:wght@600;700;800;900', frame(body, 1880, 860), 1880, 860))


if __name__ == '__main__':
    board_now(); board_sky_logo()
