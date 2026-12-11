"""Round 16: not a drawer (search takes over, pull-up sheet with everyone's beads). Run: PYTHONPATH=/home/claude/tfgen python3 r15.py /home/claude/tfdesign/project"""
from gen import page, write  # noqa
from r9 import head, frame
from r12 import still
D = '/home/claude/r16/'
shots = [('dark_0intro', '<b>First visit.</b> One card: a top-down view of the world for finding a good time to meet, three steps, Get started. Settings › About opens it again.'),
         ('dark_1brackets', '<b>No drawer.</b> The bottom sits on the page: answer and date, the beads, then Everyone’s day and Add to calendar side by side. Search is a round button under the header.'),
         ('dark_2band', '<b>Best / OK as a band.</b> A soft capsule behind the beads (solid = Best, dashed = OK).'),
         ('dark_2dots', '<b>Best / OK as dots</b> (round 15), for comparison. Brackets are the default; switch in Settings.'),
         ('dark_4full', '<b>Everyone’s day, full screen.</b> Slides up over the map; the chevron or a swipe down goes back. The meeting outline is always one hour pill.'),
         ('light_1brackets', '<b>Light theme.</b> Same layout; tapping the link button now just copies and says “Link copied”.')]
cells = ''
for n, cap in shots:
    img, h = still(D + n + '.png', (0, 0, 780, 1688), 300)
    cells += f'<figure style="margin:0;width:300px;display:flex;flex-direction:column;gap:10px">{img}<figcaption style="font-size:15px;font-weight:700;color:#A8B8D8;line-height:1.35">{cap}</figcaption></figure>'
body = head('Round 16 · not a drawer', "From David's notes on round 15: the bottom no longer looks like a drawer, search is a round button under the header, a first-visit intro, share copies at once, three ways to show Best / OK on the beads, and Everyone's day as a full screen with one hour pill highlighted. Working phone prototype: https://claude.ai/artifact/AvmmcCzmG2VyqaFqyHMWrz") + \
    f'<div style="display:flex;gap:30px;align-items:flex-start">{cells}</div>'
H = 150 + h + 150
write('R16NotADrawer.dc.html', page('Time Finder — R16 · Not a drawer', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
print(H)
