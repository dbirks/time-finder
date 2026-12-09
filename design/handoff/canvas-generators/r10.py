"""Round 10 boards: logo options, prototype now (phone + desktop), open questions.
Run: PYTHONPATH=/home/claude/tfgen python3 r10.py /home/claude/tfdesign/project
"""
import math
from gen import page, write  # noqa
from r9 import figure, head, frame, BG, CARD, CARD2, INK, MUTED

SKY = {'night': '#141B3D', 'dawn': '#C9607E', 'sunrise': '#F08A5D', 'gold': '#F4A462', 'haze': '#DCE6F3', 'sky': '#A9D3F2', 'dusk': '#6A4598', 'deep': '#34307A'}


def wedge(cx, cy, r, a0, a1, r0=0):
    p = lambda a, rr: (cx + rr * math.sin(math.radians(a)), cy - rr * math.cos(math.radians(a)))
    x0, y0 = p(a0, r); x1, y1 = p(a1, r)
    large = 1 if (a1 - a0) % 360 > 180 else 0
    if r0:
        u0, v0 = p(a1, r0); u1, v1 = p(a0, r0)
        return f'M{x0:.2f} {y0:.2f}A{r} {r} 0 {large} 1 {x1:.2f} {y1:.2f}L{u0:.2f} {v0:.2f}A{r0} {r0} 0 {large} 0 {u1:.2f} {v1:.2f}Z'
    return f'M{cx} {cy}L{x0:.2f} {y0:.2f}A{r} {r} 0 {large} 1 {x1:.2f} {y1:.2f}Z'


def mark_a(s=64):
    """A · Lit slices: the map's disc with three zones lit (the prototype's current mark)."""
    c, r = 32, 29
    return f'''<svg width="{s}" height="{s}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="{c}" cy="{c}" r="{r}" fill="#30477F"/>
<path d="{wedge(c, c, r, 0, 60)}" fill="{SKY['gold']}"/><path d="{wedge(c, c, r, 60, 120)}" fill="{SKY['sky']}"/><path d="{wedge(c, c, r, 240, 300)}" fill="{SKY['dusk']}"/>
<circle cx="{c}" cy="{c}" r="{r}" fill="none" stroke="#EAF1FF" stroke-width="3.5"/><circle cx="{c}" cy="{c}" r="6" fill="#0D1530" stroke="#EAF1FF" stroke-width="3"/></svg>'''


def mark_b(s=64):
    """B · Horizon dial: a sun on the horizon inside a 24-tick dial."""
    ticks = ''.join(f'<path d="M{32 + 25 * math.sin(math.radians(i * 15)):.2f} {32 - 25 * math.cos(math.radians(i * 15)):.2f}L{32 + (21 if i % 6 == 0 else 23) * math.sin(math.radians(i * 15)):.2f} {32 - (21 if i % 6 == 0 else 23) * math.cos(math.radians(i * 15)):.2f}" stroke="#EAF1FF" stroke-width="{2.6 if i % 6 == 0 else 1.6}" stroke-linecap="round"/>' for i in range(24))
    return f'''<svg width="{s}" height="{s}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="hb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{SKY['deep']}"/><stop offset=".55" stop-color="{SKY['dawn']}"/><stop offset=".56" stop-color="#0D1530"/><stop offset="1" stop-color="#16224A"/></linearGradient><clipPath id="hc"><circle cx="32" cy="32" r="29"/></clipPath></defs>
<circle cx="32" cy="32" r="29" fill="url(#hb)"/><g clip-path="url(#hc)"><circle cx="32" cy="35.5" r="9" fill="{SKY['sunrise']}"/><rect x="0" y="35.5" width="64" height="30" fill="#16224A"/></g>
<path d="M6 35.5h52" stroke="#EAF1FF" stroke-width="2.4" stroke-linecap="round"/>{ticks}<circle cx="32" cy="32" r="29" fill="none" stroke="#EAF1FF" stroke-width="3"/></svg>'''


def mark_c(s=64):
    """C · Pie clock: a ring of 24 sky-coloured slices with one hand pointing at the lit slice."""
    cols = ['#141B3D', '#141B3D', '#1F275C', '#1F275C', '#4A3B7A', '#C9607E', '#F08A5D', '#F7B871', '#FAD9A8', '#DCE6F3', '#A9D3F2', '#A9D3F2', '#A9D3F2', '#9CCAEE', '#9CCAEE', '#DCE3F1', '#F7D3A1', '#F4A462', '#E9725A', '#B4507F', '#6A4598', '#34307A', '#1B2150', '#141B3D']
    ring = ''.join(f'<path d="{wedge(32, 32, 29, i * 15 + 0.9, (i + 1) * 15 - 0.9, 17)}" fill="{cols[i]}"/>' for i in range(24))
    lit = wedge(32, 32, 30.5, 150 + 0.5, 165 - 0.5, 15.5)
    return f'''<svg width="{s}" height="{s}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#0D1530"/>{ring}<path d="{lit}" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linejoin="round"/>
<circle cx="32" cy="32" r="14" fill="#1D2B5A"/><path d="M32 32L{32 + 11 * math.sin(math.radians(157.5)):.2f} {32 - 11 * math.cos(math.radians(157.5)):.2f}" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round"/><circle cx="32" cy="32" r="3.2" fill="#FFFFFF"/></svg>'''


def mark_d(s=64):
    """D · Meeting point: three arcs (three places) meeting at one lit point."""
    return f'''<svg width="{s}" height="{s}" viewBox="0 0 64 64" aria-hidden="true"><rect x="3" y="3" width="58" height="58" rx="18" fill="#16224A"/>
<path d="M12 46 C 20 30, 26 24, 32 22" fill="none" stroke="{SKY['sunrise']}" stroke-width="5" stroke-linecap="round"/>
<path d="M32 50 C 32 38, 32 30, 32 22" fill="none" stroke="{SKY['sky']}" stroke-width="5" stroke-linecap="round"/>
<path d="M52 46 C 44 30, 38 24, 32 22" fill="none" stroke="{SKY['dusk']}" stroke-width="5" stroke-linecap="round"/>
<circle cx="32" cy="19" r="7.5" fill="#FFFFFF"/><circle cx="32" cy="19" r="3" fill="{SKY['gold']}"/></svg>'''


MARKS = [('A', 'Lit slices', 'The map\'s own disc with three zones lit. Reads as "pick slices". In the prototype now.', mark_a),
         ('B', 'Horizon dial', 'A sun on the horizon inside a 24-hour dial. Reads as "time of day everywhere".', mark_b),
         ('C', 'Pie clock', 'Twenty-four sky-coloured slices and one hand pointing at the lit one. Closest to the app\'s map and bars.', mark_c),
         ('D', 'Meeting point', 'Three paths (three places) meeting at one bright point. Reads as "find the time that works". Most abstract.', mark_d)]


def board_logo():
    cards = ''
    for k, name, why, fn in MARKS:
        cards += f'''<div style="flex: 1; display: flex; flex-direction: column; gap: 16px; padding: 22px; border-radius: 28px; background: {CARD}">
<div style="display: flex; align-items: center; gap: 18px"><div style="width: 132px; height: 132px; border-radius: 34px; background: #0D1530; display: grid; place-items: center; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.08)">{fn(104)}</div>
<div style="display: flex; flex-direction: column; gap: 10px">{fn(32)}{fn(20)}</div></div>
<div style="display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 18px; background: #0D1530">{fn(30)}<span style="font-size: 20px; font-weight: 900; letter-spacing: -0.01em">Time Finder</span></div>
<div style="display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 18px; background: #E8F1FB; color: #1D3557">{fn(30)}<span style="font-size: 20px; font-weight: 900; letter-spacing: -0.01em">Time Finder</span></div>
<div><b style="font-size: 18px">{k} · {name}</b><p style="margin: 6px 0 0; font-size: 15px; line-height: 1.45; font-weight: 700; color: {MUTED}">{why}</p></div></div>'''
    body = head('Logo: four original marks', 'The old mark was a placeholder. Each option at app-icon size, 32 px and 20 px (favicon), and next to the wordmark in dark and light. Nunito 900 for the wordmark. Pick one, or mix (e.g. C\'s ring with A\'s simplicity).') + f'<div style="display: flex; gap: 20px">{cards}</div>'
    write('R10Logo.dc.html', page('Time Finder — R10 · Logo', 'family=Nunito:wght@600;700;800;900', frame(body, 1880, 760), 1880, 760))


def board_phone():
    shots = [('08-phone-empty.png', '<b style="color:#EAF1FF">Start.</b> Slim header (theme lives in Settings). Search is taller, icon centred. The tray below the map has a fixed height, so adding zones never moves the map. Find a time sits at the bottom, centred.'),
             ('10-phone-scrub.png', '<b style="color:#EAF1FF">Drag across the map.</b> The slice under your finger lights up and the line under the map names it, with the time there now. Lift to add (or remove). Works for IST and the other half-hour zones too.'),
             ('09-phone-added.png', '<b style="color:#EAF1FF">Added.</b> Bright fill, thick bright border, small corners. Codes are white, bigger and nearer the rim; an added zone gets a white label. "Clear all" (with Undo) in the tray.'),
             ('11-phone-result.png', '<b style="color:#EAF1FF">Results: answer first.</b> "10:00 AM EST works for everyone", each zone\'s time, date and length. The map is the small disc in the corner. No brackets; the All row shows Best and OK.'),
             ('12-phone-result-scrolled.png', '<b style="color:#EAF1FF">Best times as ranges.</b> One row per window ("10:00–10:30 AM EST · Best", with PST and IST ranges) instead of one row per 15 minutes.'),
             ('13-phone-calendar.png', '<b style="color:#EAF1FF">Add to calendar.</b> Google Calendar, Outlook (work or school), Outlook.com, Apple Calendar & others (.ics), Copy as text.'),
             ('14-phone-map-sheet.png', '<b style="color:#EAF1FF">Map on demand.</b> The corner disc opens a sheet with the full map at the meeting time.')]
    figs = ''.join(figure(n, c, 260, alt=c.split('</b>')[0].split('>')[-1]) for n, c in shots)
    body = head('Round 10 · phone, simplified', 'From your notes on the live site. Everything here is in the prototype now; the live app still needs it (see the handoff\'s fix list).') + f'<div style="display: flex; gap: 22px; align-items: flex-start">{figs}</div>'
    write('R10Phone.dc.html', page('Time Finder — R10 · Phone', 'family=Nunito:wght@600;700;800;900', frame(body, 2160, 960), 2160, 960))


def board_desktop():
    a = figure('01-desktop-add-zones.png', '<b style="color:#EAF1FF">Desktop start.</b> Same layout as the phone: map in the middle, tray and Find a time docked at the bottom. The sky ring stays on desktop.', 680, alt='Desktop add screen.')
    b = figure('04-desktop-result.png', '<b style="color:#EAF1FF">Desktop results.</b> Answer card on top of the bars, ranges and a small map on the right, one Add to calendar button.', 680, box=(0, 0, 1440, 820), alt='Desktop results.')
    c = figure('06-add-to-calendar.png', '<b style="color:#EAF1FF">Calendar menu.</b> Microsoft\'s links open the web app; on phones they may not open the Outlook app (a known Microsoft limitation), so the .ics option stays.', 420, alt='Add to calendar menu.')
    body = head('Round 10 · desktop', 'The desktop follows the phone: one primary action per screen, at the bottom.') + f'<div style="display: flex; gap: 24px; align-items: flex-start">{a}{b}{c}</div>'
    write('R10Desktop.dc.html', page('Time Finder — R10 · Desktop', 'family=Nunito:wght@600;700;800;900', frame(body, 1940, 820), 1940, 820))


def board_questions():
    def opt(k, t, d, on=False):
        return f'<div style="padding: 14px 16px; border-radius: 18px; background: {"#FFFFFF" if on else CARD2}; color: {"#0D1530" if on else INK}"><b style="font-size: 16px">{k} · {t}</b>{" <span style=\"font-size:12px;font-weight:900;opacity:.7\">(prototype)</span>" if on else ""}<div style="margin-top: 4px; font-size: 14px; line-height: 1.45; font-weight: 700; opacity: .8">{d}</div></div>'
    q = [('Q1 · Should the first screen show the current time?', 'You asked whether showing "now" fits what the app is for. The map has to be coloured by some moment.', [
            ('A', 'Now, quietly', 'Map coloured for right now (ADR-0013). No times on the labels; the line under the map gives "9:10 PM now" only for the slice you touch.', True),
            ('B', 'Now, said out loud', 'Same map, plus a small "Now · 10:40 PM EST" note above it.', False),
            ('C', 'No time at all', 'Flat, even colours on the first screen; the sky colours appear only once there is a meeting time.', False),
            ('D', 'A typical workday', 'Colour the map for noon in your zone, so the first screen always looks the same.', False)]),
         ('Q2 · What does lifting your finger do after a drag?', 'Dragging shows each zone as you go.', [
            ('A', 'Lift adds or removes', 'Whatever is under your finger when you lift is toggled. Slide off the map to cancel.', True),
            ('B', 'Lift only previews', 'Dragging just shows names; a separate tap adds.', False)]),
         ('Q3 · Brackets over the day bars', 'They overlapped and looked odd; the All row and the ranges now carry Best and OK.', [
            ('A', 'Drop them', 'All row (solid = Best, outline = OK) and the ranges list are enough.', True),
            ('B', 'Keep a thin bracket', 'One quiet bracket per window, no label.', False)]),
         ('Q4 · Half-hour zones on the map', 'IST is now pickable on the line between PKT and BST.', [
            ('A', 'Label IST only', 'Other half-hour zones (Iran, Afghanistan, Myanmar, central Australia, Newfoundland) work but are named only when you touch them.', True),
            ('B', 'Label all of them', 'More complete, more crowded.', False)])]
    cols = ''.join(f'<div style="flex: 1; display: flex; flex-direction: column; gap: 10px; padding: 20px; border-radius: 28px; background: {CARD}"><b style="font-size: 19px">{t}</b><span style="font-size: 14px; font-weight: 700; color: {MUTED}">{sub}</span>{"".join(opt(*o) for o in opts)}</div>' for t, sub, opts in q)
    body = head('Questions for round 11', 'White option = what the prototype does now. Answer with a letter per question.') + f'<div style="display: flex; gap: 18px; align-items: flex-start">{cols}</div>'
    write('R10Questions.dc.html', page('Time Finder — R10 · Questions', 'family=Nunito:wght@600;700;800;900', frame(body, 1880, 820), 1880, 820))


if __name__ == '__main__':
    board_logo(); board_phone(); board_desktop(); board_questions()
