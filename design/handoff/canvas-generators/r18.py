"""Round 18: calmer (search takes over, pull-up sheet with everyone's beads). Run: PYTHONPATH=/home/claude/tfgen python3 r15.py /home/claude/tfdesign/project"""
from gen import page, write  # noqa
from r9 import head, frame
from r12 import still
D = '/home/claude/r18/'
shots = [('dark_0intro', '<b>Intro leads with the why.</b> “Find a good time to meet with your team, wherever you all are.” Four steps, including Compare.'),
         ('dark_2three', '<b>Calmer main screen.</b> No night shading, no answer line; the date chip sits top left, search top right. The sun sits just outside the rim and glides as you slide.'),
         ('dark_3drag', '<b>Now is a small grey pointer.</b> No Now button; dragging within 10 minutes of now snaps onto it. Best/OK brackets never squash; OK is dotted.'),
         ('lb_main', '<b>Least bad.</b> When nothing works, dotted grey brackets mark the least bad times and only the best of them is labelled. Neighbouring labels (AEDT) move in or out to avoid overlaps.'),
         ('dark_4settings', '<b>Settings = theme.</b> Plus About. Tapping anywhere outside closes it and does nothing else.'),
         ('lb_search', '<b>Search.</b> Slightly bigger mini globes.')]
cells = ''
for n, cap in shots:
    img, h = still(D + n + '.png', (0, 0, 780, 1688), 300)
    cells += f'<figure style="margin:0;width:300px;display:flex;flex-direction:column;gap:10px">{img}<figcaption style="font-size:15px;font-weight:700;color:#A8B8D8;line-height:1.35">{cap}</figcaption></figure>'
body = head('Round 18 · calmer', "From David's notes on round 17: length fixed at 30 min, intro leads with the purpose, no night shading, settings = theme, the answer line and Best link gone, date chip top left, a quiet 'now' that the slider snaps to, a sun that glides just outside the rim, brackets that never squash (and Least bad), and map labels that dodge each other. Working phone prototype: https://claude.ai/artifact/A5TZA6V3EqLvHYhuVGY2zw") + \
    f'<div style="display:flex;gap:30px;align-items:flex-start">{cells}</div>'
H = 150 + h + 150
write('R18Calm.dc.html', page('Time Finder — R18 · Calmer', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
print(H)
