"""Round 14: sky beads in the real flow (phone stills from the working prototype). Run: PYTHONPATH=/home/claude/tfgen python3 r14.py /home/claude/tfdesign/project"""
from gen import page, write  # noqa
from r9 import head, frame
from r12 import still
D = '/home/claude/r14/'
shots = [('u_dark_a_start', '<b>A · Both screens.</b> Start: beads under the zones, starting at the current time. The shadow and the labels follow.'),
         ('u_dark_a_results', '<b>A · Results.</b> Same beads, now with rating dots (solid = Best, ring = OK). The day bars stay and follow the beads.'),
         ('u_dark_b_start', '<b>B · One screen.</b> No results page: length and date sit in the tray, the line under the map says who is too early or too late.'),
         ('u_dark_b_best', '<b>B · after “Best ›”.</b> The ball jumps to the best window; Add to calendar is right there.'),
         ('u_dark_c_start', '<b>C · Results only.</b> Start screen stays as it is (map at now, no beads).'),
         ('u_dark_c_results', '<b>C · Results.</b> Big map instead of day bars, windows as chips, beads at the bottom.')]
cells = ''
for n, cap in shots:
    img, h = still(D + n + '.png', (0, 0, 780, 1688), 300)
    cells += f'<figure style="margin:0;width:300px;display:flex;flex-direction:column;gap:10px">{img}<figcaption style="font-size:15px;font-weight:700;color:#A8B8D8;line-height:1.35">{cap}</figcaption></figure>'
body = head('Round 14 · sky beads in the real flow', 'David picked the sky beads. Three places to put them: A on both screens, B one screen with no results page, C on the results screen only. Starts at the current time; drag or tap, snaps to 15 minutes; the map stays put and the shadow moves. Working phone prototype: https://claude.ai/artifact/6kSt1gK6ugB5XHNipnB2aJ') + \
    f'<div style="display:flex;gap:30px;align-items:flex-start">{cells}</div>'
H = 150 + h + 150
write('R14Beads.dc.html', page('Time Finder — R14 · Sky beads', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
print(H)
