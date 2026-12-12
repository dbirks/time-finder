"""Round 19: grab the sun (search takes over, pull-up sheet with everyone's beads). Run: PYTHONPATH=/home/claude/tfgen python3 r15.py /home/claude/tfdesign/project"""
from gen import page, write  # noqa
from r9 import head, frame
from r12 import still
D = '/home/claude/r19/'
shots = [('dark_0intro', '<b>Intro.</b> “Time Finder”, then “Find a good time to meet with your team.”, the pie sentence and four short steps.'),
         ('dark_1two', '<b>After the first tap</b> the hint fades away for good. Quieter date chip, a soft halo round the search button, shadows under the buttons.'),
         ('dark_2sun', '<b>Grab the sun.</b> Drag it round the map to change the time (15° = 1 hour); it snaps to now nearby. “now” sits above its pointer and fades under the ball.'),
         ('many_main', '<b>Ten zones.</b> No “someone’s asleep” in the bubble; every least-bad time gets its “Least bad” bracket. Labels dodge each other.'),
         ('many_compare', '<b>Compare with many zones.</b> Rows keep their size and the page scrolls; no “+1”.'),
         ('many_compare2', '<b>Least bad in Compare.</b> Dotted pills on the Everyone row; the list rows get a soft shadow. Calendar: title “Meeting”, one line per zone.')]
cells = ''
for n, cap in shots:
    img, h = still(D + n + '.png', (0, 0, 780, 1688), 300)
    cells += f'<figure style="margin:0;width:300px;display:flex;flex-direction:column;gap:10px">{img}<figcaption style="font-size:15px;font-weight:700;color:#A8B8D8;line-height:1.35">{cap}</figcaption></figure>'
body = head('Round 19 · grab the sun', "From David's notes on round 18: intro wording, drag the sun, snappier motion, 'now' above its pointer, no 'someone's asleep', every Least bad labelled, a hint that fades after the first tap, quieter date chip and soft shadows, Compare that scrolls with Least bad and no +1, and calendar events titled 'Meeting' with one line per zone. Working phone prototype: https://claude.ai/artifact/NzK3QXZg6j1Ttz3r4eq4N6") + \
    f'<div style="display:flex;gap:30px;align-items:flex-start">{cells}</div>'
H = 150 + h + 150
write('R19Grab.dc.html', page('Time Finder — R19 · Grab the sun', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
print(H)
