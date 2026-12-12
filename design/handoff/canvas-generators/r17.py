"""Round 17: polish (search takes over, pull-up sheet with everyone's beads). Run: PYTHONPATH=/home/claude/tfgen python3 r15.py /home/claude/tfdesign/project"""
from gen import page, write  # noqa
from r9 import head, frame
from r12 import still
D = '/home/claude/r17/'
shots = [('dark_0intro', '<b>Intro, new wording.</b> “…time zones spread out like slices of a pie…”; “Slide the time bar”; no fine print.'),
         ('dark_2two', '<b>Steady bottom.</b> The time bar keeps one height, so the second zone adds Best/OK brackets (fading in) without moving anything. Half-hour zones (NST, IRST, AFT, IST, MMT, ACDT) are labelled.'),
         ('light_7demo', '<b>Compare time zones</b> (greyed out under two zones) and Add to calendar / Add time zone. Badge: white number on blue.'),
         ('dark_4compare', '<b>Compare time zones page.</b> Bars only, a grab bar at the top, one hour pill highlighted.'),
         ('dark_5dragdown', '<b>Drag it down.</b> The page follows the finger; past 90 px it slides away, otherwise it springs back.'),
         ('dark_6search', '<b>Search.</b> A trash can removes a zone (the × at the top only closes). No quick-add chips.')]
cells = ''
for n, cap in shots:
    img, h = still(D + n + '.png', (0, 0, 780, 1688), 300)
    cells += f'<figure style="margin:0;width:300px;display:flex;flex-direction:column;gap:10px">{img}<figcaption style="font-size:15px;font-weight:700;color:#A8B8D8;line-height:1.35">{cap}</figcaption></figure>'
body = head('Round 17 · polish', "From David's notes on round 16: intro wording, trash icons in search, no quick add, calmer map taps (no name flash, messages clear after 2 s), every half-hour zone labelled, no layout jump, Compare time zones (bars only, drag down to close), and the time-bar drag fixed. Working phone prototype: https://claude.ai/artifact/S4d7PvjKNiE6uiHpz2cLPD") + \
    f'<div style="display:flex;gap:30px;align-items:flex-start">{cells}</div>'
H = 150 + h + 150
write('R17Polish.dc.html', page('Time Finder — R17 · Polish', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
print(H)
