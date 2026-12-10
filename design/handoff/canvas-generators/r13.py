"""Round 13: one bar, one ball (stills from the live explorer). Run: PYTHONPATH=/home/claude/tfgen python3 r13.py /home/claude/tfdesign/project"""
from gen import page, write  # noqa
from r9 import head, frame
from r12 import still
a, ha = still('/home/claude/r12/ex2_m600.png', (0, 140, 2100, 2068), 1960)
body = head('Round 13 · one bar, one ball', 'A dot track · B sky beads · C pick up the meeting · D dots that rate · E ball stays, day moves · F everyone\'s clock · G stretch to set the length. Map stays put, only the shadow moves; fixed-width labels so nothing jiggles. Live: https://claude.ai/artifact/6RKjGoqg3JaNCTGTMzXtHw') + f'<div>{a}</div>'
H = 150 + ha + 60
write('R13Bar.dc.html', page('Time Finder — R13 · One bar, one ball', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
print(H)
