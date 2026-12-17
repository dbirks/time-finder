"""Round 22 (final): David's notes on round 21. Run: PYTHONPATH=/home/claude/tfgen:/home/claude/tfmap python3 r22.py OUT"""
import base64
from gen import page, write  # noqa
from r9 import head, frame, MUTED
from r12 import still
from PIL import Image
D = '/home/claude/time-finder/design/handoff/prototype/screenshots/final/'
A = '/home/claude/time-finder/design/handoff/app/'
def fig(inner, cap, w):
    return f'<figure style="margin:0;width:{w}px;display:flex;flex-direction:column;gap:10px">{inner}<figcaption style="font-size:15px;font-weight:700;color:{MUTED};line-height:1.4">{cap}</figcaption></figure>'
def shot(n, cap, w=300):
    im = Image.open(D + n); return fig(still(D + n, (0, 0, im.width, im.height), w)[0], cap, w)
def png(p, s): return f'<img src="data:image/png;base64,{base64.b64encode(open(p, "rb").read()).decode()}" width="{s}" height="{s}" alt="" style="display:block">'
B = lambda t: f'<b style="color:#EAF1FF">{t}</b>'
row1 = shot('18-phone-twelve-zones.png', f'{B("Labels never overlap.")} Each label wants its own slice; neighbours push apart with a small gap and settle as close to home as they can, with a thin leader when pushed off their slice. When zones come and go, labels slide back to their best spot; new ones grow in, removed ones shrink away. Times read “10:00 AM”, not “10:00a”.') + \
    shot('06-phone-compare.png', f'{B("Compare time zones.")} Hour labels read 12 AM · 6 AM · noon · 6 PM · 12 AM, and repeat at the bottom once there are two zones. OK hours on the Everyone row get diagonal lines. “When it works” is now {B("Good times to meet")}.') + \
    shot('05-phone-calendar.png', f'{B("Add to calendar")} opens over frosted glass, like search. The button stays sharp at its spot; tapping anywhere else closes the menu.') + \
    shot('15-phone-update-ready.png', f'{B("A new version is ready · Reload")} now lives in the one line under the map, where it never covers anything (same on desktop).') + \
    shot('16-phone-offline-calendar.png', f'{B("Offline:")} the three calendar rows that open a website say {B("Needs to be online")}.') + \
    shot('01-phone-intro.png', f'{B("timezone pie")}, lower case, with “pie” in the sunset orange. The logo is the served slice (A), with the pie itself centred.')
icons = ''.join(f'<div style="display:flex;flex-direction:column;align-items:center;gap:8px">{png(A + n, s)}<span style="font-size:13px;font-weight:800;color:{MUTED}">{c}</span></div>' for n, s, c in [('icon-512.png', 200, 'App icon'), ('icon-maskable-512.png', 200, 'Android (full bleed)'), ('icon-monochrome-512.png', 200, 'Single colour'), ('apple-touch-icon.png', 160, 'iPhone'), ('icon-192.png', 96, '96'), ('favicon-32.png', 32, '32')])
iconcard = f'<div style="width:1000px;border-radius:28px;background:#16224A;padding:24px 26px;display:flex;flex-direction:column;gap:16px"><div style="font-size:22px;font-weight:900">Icons: the pie is centred, the served slice pokes out to the right</div><div style="display:flex;gap:26px;align-items:flex-end">{icons}</div><div style="font-size:15px;font-weight:700;color:{MUTED};line-height:1.4">No home-screen shortcuts (David: they don’t fit the app). Splash and iPhone first paint use the same centred pie on #0D1530.</div></div>'
row2 = shot('11-desktop-calendar.png', f'{B("Desktop:")} the same frosted glass behind Add to calendar.', 680) + shot('18-phone-twelve-zones.png'.replace('18-phone-twelve-zones', '08-desktop-dark'), f'{B("Desktop")} with the lowercase wordmark and AM/PM labels.', 680)
body = head('Round 22 · final touches', 'David’s notes on round 21, all in the final prototype: https://claude.ai/artifact/Dr6d2kPnsyiYi1uwiuw8wQ') + \
    f'<div style="display:flex;gap:26px;align-items:flex-start">{row1}</div><div style="display:flex;gap:26px;align-items:flex-start">{row2}{iconcard}</div>'
H = 1560
write('R22Final.dc.html', page('timezone pie — R22 · Final touches', 'family=Nunito:wght@600;700;800;900', frame(body, 2700, H), 2700, H))
