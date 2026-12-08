"""Round 9 boards: what the prototype does now (screenshots) + the sky-ring question.
Run: python3 r9.py /home/claude/tfdesign/project
"""
import base64, io, sys
from PIL import Image
from gen import page, write  # noqa  (gen reads the output dir from argv[1])

SHOTS = '/home/claude/time-finder/design/handoff/prototype/screenshots/'
BG, CARD, CARD2, INK, MUTED = '#0D1530', '#16224A', '#1D2B5A', '#EAF1FF', '#A8B8D8'


def img(name, box=None, width=None, q=86):
    im = Image.open(SHOTS + name).convert('RGB')
    if box:
        im = im.crop(box)
    if width and im.width > width * 2:
        im = im.resize((width * 2, round(im.height * width * 2 / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=q)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(), im.width, im.height


def figure(name, cap, w, box=None, alt='', radius=28):
    src, iw, ih = img(name, box, w)
    h = round(w * ih / iw)
    return f'''<figure style="margin: 0; display: flex; flex-direction: column; gap: 10px; width: {w}px">
<img src="{src}" alt="{alt}" width="{w}" height="{h}" style="display: block; border-radius: {radius}px; box-shadow: 0 0 0 1px rgba(255,255,255,0.08)">
<figcaption style="font-size: 14px; line-height: 1.45; font-weight: 700; color: {MUTED}">{cap}</figcaption></figure>'''


def head(title, sub):
    return f'<div><h1 style="margin: 0; font-size: 30px; font-weight: 900">{title}</h1><p style="margin: 6px 0 0; font-size: 16px; font-weight: 700; color: {MUTED}; max-width: 1500px">{sub}</p></div>'


def frame(body, w, h):
    return f'<div style="width: {w}px; height: {h}px; box-sizing: border-box; padding: 36px 44px; background: {BG}; color: {INK}; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 22px">{body}</div>'


def board_now():
    phones = ''.join(figure(n, c, 320, alt=a) for n, c, a in [
        ('10-phone-add-zones.png', '<b style="color:#EAF1FF">Add screen.</b> Disc with slice codes, ~10 px from the sides, centred in the space under the button. Every added slice: thick rounded rim + big chip.', 'Phone add screen with the disc map.'),
        ('13-phone-tap-slice.png', '<b style="color:#EAF1FF">Tap a slice.</b> It fills with its own vivid colour; the card says what it is with Add (or Remove if it is already in).', 'Phone with a tapped slice and the bottom card.'),
        ('15-phone-results-banner.png', '<b style="color:#EAF1FF">Results.</b> One row of controls, then the top of the disc as a banner, then the answer and the bars. Corner button opens the whole map.', 'Phone results screen with the map banner.'),
    ])
    bars = figure('05-lined-up-dark.png', '<b style="color:#EAF1FF">Day bars.</b> Hour pills; the Everyone row now uses the same pills: solid with a thumb = Best, outlined with a tilde = OK, empty = someone is asleep. Half hours stays a toggle on desktop.', 900, box=(30, 320, 1040, 700), alt='Desktop day bars with rated Everyone pills.')
    mapc = figure('01-add-zones-dark.png', '<b style="color:#EAF1FF">Highlight.</b> All added slices the same: 10 px vivid rim on a rounded wedge, big black chip. No separate selected state.', 760, box=(330, 560, 1110, 1000), alt='Desktop map with three added slices.')
    body = head('Round 9 · what the prototype does now', 'Your notes: lower the phone disc and keep the codes, a little more padding; banner on results that fits with the bars; rim C, rounder, same thick rim and big chip on every added slice; mark Best and OK pills; query-parameter links (ADR-0011); tilde for OK.') + \
        f'<div style="display: flex; gap: 36px; align-items: flex-start"><div style="display: flex; gap: 24px">{phones}</div><div style="display: flex; flex-direction: column; gap: 28px">{bars}{mapc}</div></div>'
    write('R9Now.dc.html', page('Time Finder — R9 · Prototype now', 'family=Nunito:wght@600;700;800;900', frame(body, 2080, 1180), 2080, 1180))


def board_ring():
    a = figure('01-add-zones-dark.png', '<b style="color:#EAF1FF">A · Keep the ring (desktop).</b> Sky ring outside a thin gap, with the 7 AM / noon / 7 PM / midnight pills and hour labels.', 600, box=(330, 360, 1110, 1140), alt='Map with the outer sky ring.')
    b = figure('16-map-without-ring.png', '<b style="color:#EAF1FF">B · Drop it everywhere.</b> Just the disc, like the phone. Bigger map, slice codes stay, the time of day reads only from the slice colours and chips.', 600, box=(300, 380, 1140, 1220), alt='Map without the outer ring.')
    q = f'''<div style="flex: 1; display: flex; flex-direction: column; gap: 14px; padding: 24px; border-radius: 28px; background: {CARD}; font-size: 17px; line-height: 1.5; font-weight: 700">
<span style="font-size: 20px; font-weight: 900">Did I read this right?</span>
<span>“I don't think we need the extra little segment apart, and then the outside there.”</span>
<span style="color: {MUTED}">I read it as the outer sky ring and the gap between it and the map. The prototype keeps it on desktop for now; Settings › “Sky ring around the map” switches it off so you can compare. If you meant something else (the gap inside a highlighted slice, the inner circle), say which.</span></div>'''
    body = head('Open: the outer ring', 'One question left from your notes. Phones never show the ring.') + f'<div style="display: flex; gap: 28px; align-items: flex-start">{a}{b}{q}</div>'
    write('R9Ring.dc.html', page('Time Finder — R9 · Outer ring', 'family=Nunito:wght@600;700;800;900', frame(body, 1880, 880), 1880, 880))


if __name__ == '__main__':
    board_now(); board_ring()
