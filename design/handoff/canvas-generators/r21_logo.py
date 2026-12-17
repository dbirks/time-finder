"""Round 21: Timezone Pie logo directions. Run: PYTHONPATH=/home/claude/tfgen:/home/claude/tfmap python3 r21_logo.py /home/claude/tfdesign/project"""
import base64, sys
sys.path.insert(0, '/home/claude/r21/logo')
from gen import page, write  # noqa
from r9 import head, frame, MUTED
from logos import CONCEPTS, tile
D = '/home/claude/r21/logo/'
def png(path): return 'data:image/png;base64,' + base64.b64encode(open(path, 'rb').read()).decode()
def cap(t): return f'<div style="font-size:13px;font-weight:800;color:{MUTED};text-align:center">{t}</div>'
def col(inner, label, w=None):
    return f'<div style="display:flex;flex-direction:column;align-items:center;gap:8px;{f"width:{w}px;" if w else ""}">{inner}{cap(label)}</div>'
rows = ''
for L, name, fn, desc in CONCEPTS:
    rec = L == 'A'
    dark = col(tile(fn, size=176, uid=L + 'd'), 'Dark icon')
    light = col(tile(fn, bg='#E8F1FB', inner_bg='#E8F1FB', size=176, uid=L + 'l') if L != 'D' else tile(fn, bg='#E8F1FB', size=176, uid=L + 'l'), 'Light icon')
    mask = col(f'<div style="position:relative;width:176px;height:176px">{tile(fn, size=176, shape="circle", scale=0.86, uid=L + "m")}<div style="position:absolute;inset:17.6px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(255,255,255,.35) inset"></div></div>', 'Android circle crop<br>(ring = safe zone)')
    home = col(f'''<div style="width:236px;height:176px;border-radius:24px;background:linear-gradient(160deg,#3B5BA9,#7B5EA7 55%,#E9906A);display:flex;align-items:center;justify-content:center;gap:16px">
<div style="display:flex;flex-direction:column;align-items:center;gap:6px">{tile(fn, size=64, uid=L + 'h')}<span style="font-size:11px;font-weight:700;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.4)">Timezone Pie</span></div>
<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="width:64px;height:64px;border-radius:14px;background:rgba(255,255,255,.75)"></div><span style="font-size:11px;font-weight:700;color:#fff">Calendar</span></div>
<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="width:64px;height:64px;border-radius:14px;background:rgba(255,255,255,.55)"></div><span style="font-size:11px;font-weight:700;color:#fff">Mail</span></div></div>''', 'Home screen')
    smalls = ''.join(f'<img src="{png(D + f"small_{L}_{s}.png")}" width="{s}" height="{s}" alt="">' for s in (48, 32, 16))
    zoom = f'<img src="{png(D + f"small_{L}_16.png")}" width="64" height="64" style="image-rendering:pixelated;border-radius:6px" alt="">'
    small = col(f'<div style="height:176px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:14px"><div style="display:flex;align-items:end;gap:14px">{smalls}</div>{zoom}</div>', '48 · 32 · 16 px,<br>and 16 px blown up')
    mono = col(f'<div style="width:176px;height:176px;border-radius:50%;background:#2B3A33;display:grid;place-items:center">{tile(fn, bg="#2B3A33", size=150, shape="none", mono="#CFE8D8", uid=L + "o", scale=0.9)}</div>', 'Single colour<br>(Android themed icons)')
    mono = mono.replace('#2B3A33', '#28324A').replace('#CFE8D8', '#D6E2FF')
    word = col(f'''<div style="height:176px;display:flex;align-items:center;gap:14px">{tile(fn, size=84, shape="none", uid=L + "w", scale=1.1)}<span style="font-size:44px;font-weight:900;letter-spacing:-.02em;line-height:1">timezone<span style="color:#F4A462"> pie</span></span></div>''', 'Wordmark')
    badge = '<span style="margin-left:10px;padding:4px 12px;border-radius:999px;background:#FFFFFF;color:#0D1530;font-size:14px;font-weight:900;vertical-align:middle">Recommended</span>' if rec else ''
    label = f'<div style="width:300px;display:flex;flex-direction:column;gap:8px"><div style="font-size:26px;font-weight:900">{L}. {name}{badge}</div><div style="font-size:16px;font-weight:700;color:{MUTED};line-height:1.4">{desc}</div></div>'
    rows += f'<div style="display:flex;align-items:flex-start;gap:26px;padding:22px 26px;border-radius:28px;background:{"#1D2B5A" if rec else "#16224A"}">{label}{dark}{light}{mask}{home}{small}{mono}{word}</div>'
body = head('Round 21 · a logo for Timezone Pie', 'Five directions, each shown as the app icon on dark and light, in Android’s circle crop, on a home screen, at real small sizes, in one colour, and with the wordmark. All use the app’s sky colours and no green. A is the recommendation: it is the map’s own pie with one slice served, like a zone you’ve added.') + f'<div style="display:flex;flex-direction:column;gap:16px">{rows}</div>'
H = 1560
write('R21Logo.dc.html', page('Timezone Pie — R21 · Logo directions', 'family=Nunito:wght@600;700;800;900', frame(body, 2400, H), 2400, H))
print(H)
