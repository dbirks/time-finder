"""Round 15: one screen (search takes over, pull-up sheet with everyone's beads). Run: PYTHONPATH=/home/claude/tfgen python3 r15.py /home/claude/tfdesign/project"""
from gen import page, write  # noqa
from r9 import head, frame
from r12 import still
D = '/home/claude/r15/'
shots = [('b_dark_best', '<b>The one screen.</b> Header: search (with a count), share, settings. The map fills the middle; the bottom panel has the answer, the date chip and the beads.'),
         ('a2_search', '<b>Search takes over.</b> Tap the search button: it grows into a frosted full screen with your zones, Clear all and quick picks.'),
         ('a3_typing', '<b>Add several in a row.</b> Pick a match and the box clears for the next one; the picker stays open until Done.'),
         ('a4_added', '<b>Your zones.</b> Each with its time at the chosen moment and an × (now centred). Done goes back to the map.'),
         ('b_dark_exp', "<b>Pull up: everyone's day.</b> One string of beads per zone in its own sky, the meeting as a frame across them, the All row, and the windows."),
         ('a9_june', '<b>Any slice is pickable.</b> In June nobody big is on UTC−9 (Alaska moves to −8); the slice now picks the Gambier Islands, or a plain UTC offset if nobody is there.')]
cells = ''
for n, cap in shots:
    img, h = still(D + n + '.png', (0, 0, 780, 1688), 300)
    cells += f'<figure style="margin:0;width:300px;display:flex;flex-direction:column;gap:10px">{img}<figcaption style="font-size:15px;font-weight:700;color:#A8B8D8;line-height:1.35">{cap}</figcaption></figure>'
body = head('Round 15 · one screen', "From David's notes on round 14: search collapses to a button and opens full screen; no zone tray, no length picker; the date is a small chip; the bottom panel pulls up to show everyone's beads. Working phone prototype: https://claude.ai/artifact/2Bg8Ew1tB7MzAgScQDWMtJ") + \
    f'<div style="display:flex;gap:30px;align-items:flex-start">{cells}</div>'
H = 150 + h + 150
write('R15OneScreen.dc.html', page('Time Finder — R15 · One screen', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
print(H)
