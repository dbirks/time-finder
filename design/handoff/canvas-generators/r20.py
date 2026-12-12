"""Round 20: desktop layout for the one screen. Run: PYTHONPATH=/home/claude/tfgen python3 r20.py /home/claude/tfdesign/project"""
from gen import page, write  # noqa
from r9 import head, frame
from r12 import still
D = '/home/claude/r20/'
shots = [('dark_1440_drag', '<b>Desktop, dark.</b> Map left with the date chip; the time bar under it; the panel on the right holds search, the zones, Compare time zones, When it works and Add to calendar.'),
         ('light_1440_search', '<b>Search inline.</b> Results drop down under the box; picking one keeps the box focused for the next.'),
         ('dark_1280_drag', '<b>1280 × 760.</b> The map shrinks to fit; the panel scrolls with Add to calendar pinned at the bottom.'),
         ('light_1440_cal', '<b>Add to calendar</b> opens above the button, as on the phone.')]
rows = ''
for k in range(0, 4, 2):
    cells = ''
    for n, cap in shots[k:k + 2]:
        from PIL import Image
        w, hh = Image.open(D + n + '.png').size
        img, h = still(D + n + '.png', (0, 0, w, hh), 960)
        cells += f'<figure style="margin:0;width:960px;display:flex;flex-direction:column;gap:10px">{img}<figcaption style="font-size:16px;font-weight:700;color:#A8B8D8;line-height:1.35">{cap}</figcaption></figure>'
    rows += f'<div style="display:flex;gap:30px;align-items:flex-start">{cells}</div>'
body = head('Round 20 · desktop', "The one-screen design on a wide screen (980 px and up): no zone picker overlay and no full-screen Compare, everything visible at once. Working prototype (resize the window to switch): https://claude.ai/artifact/F7kAfBxJL3Fy3NVgb4iTgP") + f'<div style="display:flex;flex-direction:column;gap:34px">{rows}</div>'
H = 1500
write('R20Desktop.dc.html', page('Time Finder — R20 · Desktop', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
print(H)
