"""Round 12: five bottom day sliders (stills from the live explorer artifact).
Run: PYTHONPATH=/home/claude/tfgen python3 r12.py /home/claude/tfdesign/project
"""
import base64, io
from PIL import Image
from gen import page, write  # noqa
from r9 import head, frame, MUTED

def still(path, box, w):
    im = Image.open(path).convert('RGB').crop(box)
    if im.width > w * 1.5: im = im.resize((round(w * 1.5), round(im.height * w * 1.5 / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=84)
    h = round(w * im.height / im.width)
    return f'<img src="data:image/webp;base64,{base64.b64encode(buf.getvalue()).decode()}" width="{w}" height="{h}" alt="" style="display:block;border-radius:24px">', h

def board():
    a, ha = still('/home/claude/r12/ex_m600.png', (0, 150, 2100, 1090), 1960)
    b, hb = still('/home/claude/r12/ex_m1260.png', (0, 150, 2100, 960), 1960)
    body = head('Round 12 · a day slider at the bottom, five ways', 'Sun arc · gradient rail · mini lanes · day wheel · horizon. The globe turns so the sunlit side stays on top (or keep north fixed and let the shadow move). Live version you can drag: https://claude.ai/artifact/Md3zz4HZqWrqYwHTcQPgbm') + \
        f'<div style="display:flex;flex-direction:column;gap:12px"><b style="font-size:17px">10:00 AM EST: works for everyone</b>{a}<b style="font-size:17px;margin-top:10px">9:00 PM EST: someone is asleep (the sun knob turns into the moon)</b>{b}</div>'
    H = 150 + ha + hb + 110
    write('R12Slider.dc.html', page('Time Finder — R12 · Day slider', 'family=Nunito:wght@600;700;800;900', frame(body, 2040, H), 2040, H))
    print(H)

if __name__ == '__main__':
    board()
