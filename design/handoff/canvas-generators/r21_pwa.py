"""Round 21: Timezone Pie as an installable app (PWA). Run: PYTHONPATH=/home/claude/tfgen:/home/claude/tfmap python3 r21_pwa.py OUT"""
import sys
sys.path.insert(0, '/home/claude/r21/logo')
from gen import page, write  # noqa
from r9 import head, frame, MUTED
from r12 import still
from logos import served, tile
D = '/home/claude/r21/proto/shots/'
P21 = 'https://claude.ai/artifact/HZZhSqVCn6xUdQszdEtUqT'
def fig(inner, cap, w):
    return f'<figure style="margin:0;width:{w}px;display:flex;flex-direction:column;gap:10px">{inner}<figcaption style="font-size:15px;font-weight:700;color:{MUTED};line-height:1.4">{cap}</figcaption></figure>'
def phone(name, cap, w=300):
    from PIL import Image
    im = Image.open(D + name); img, h = still(D + name, (0, 0, im.width, im.height), w)
    return fig(img, cap, w)
logo = lambda px, bg='#0D1530': tile(served, bg=bg, size=px, shape='none', uid=f'pw{px}{bg[1:]}')
# drawn mockups
def splash():
    return fig(f'''<div style="width:300px;height:649px;border-radius:24px;background:#0D1530;box-shadow:0 0 0 1px rgba(255,255,255,.08);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;position:relative">
<div style="width:150px;height:150px;border-radius:50%;display:grid;place-items:center">{logo(150)}</div></div>''',
        '<b style="color:#EAF1FF">Opening splash.</b> Android draws it from the manifest: the icon on the background colour #0D1530. index.html paints the same screen before the code loads, so iPhone and desktop never flash white.', 300)
def shortcuts():
    return fig(f'''<div style="width:300px;height:649px;border-radius:24px;background:linear-gradient(170deg,#3B5BA9,#7B5EA7 55%,#E9906A);box-shadow:0 0 0 1px rgba(255,255,255,.08);position:relative;overflow:hidden">
<div style="position:absolute;inset:0;background:rgba(0,0,0,.28)"></div>
<div style="position:absolute;left:30px;top:300px;width:236px;border-radius:22px;background:#F4F6FB;color:#1D3557;box-shadow:0 18px 40px rgba(0,0,0,.35);padding:8px">
<div style="display:flex;align-items:center;gap:12px;padding:10px 10px"><span style="width:28px;height:28px;border-radius:9px;background:#E8F1FB;display:grid;place-items:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1D3557" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span><b style="font-size:15px">Add time zone</b></div>
<div style="display:flex;align-items:center;gap:12px;padding:10px 10px"><span style="width:28px;height:28px;border-radius:9px;background:#E8F1FB;display:grid;place-items:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1D3557" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg></span><b style="font-size:15px">Compare time zones</b></div></div>
<div style="position:absolute;left:30px;top:410px;display:flex;flex-direction:column;align-items:center;gap:6px">{tile(served, size=72, uid='sc')}<span style="font-size:12px;font-weight:700;color:#fff">Timezone Pie</span></div></div>''',
        '<b style="color:#EAF1FF">Long-press the icon</b> (Android, and the dock menu on desktop): two shortcuts. <i>Add time zone</i> opens search; <i>Compare time zones</i> opens Compare with your saved zones.', 300)
def chrome_install():
    return fig(f'''<div style="width:500px;height:300px;border-radius:18px;background:#E8EBF1;box-shadow:0 0 0 1px rgba(255,255,255,.08);overflow:hidden;color:#1F2937;font-family:system-ui,sans-serif">
<div style="height:44px;display:flex;align-items:center;gap:10px;padding:0 14px;background:#DDE1E9"><span style="width:10px;height:10px;border-radius:50%;background:#F26B5E"></span><span style="width:10px;height:10px;border-radius:50%;background:#F5BE4F"></span><span style="width:10px;height:10px;border-radius:50%;background:#5BC55B"></span>
<div style="flex:1;margin-left:14px;height:30px;border-radius:999px;background:#fff;display:flex;align-items:center;padding:0 14px;font-size:14px;gap:8px"><span style="color:#6B7280">timezonepie.com</span><span style="margin-left:auto;width:24px;height:24px;border-radius:6px;background:#E0E7FF;display:grid;place-items:center"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3D7BD9" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M12 8v6M9 11l3 3 3-3"/></svg></span></div></div>
<div style="position:relative;height:256px;background:#0D1530">
<div style="position:absolute;right:20px;top:10px;width:300px;border-radius:14px;background:#fff;box-shadow:0 12px 30px rgba(0,0,0,.35);padding:18px;display:flex;flex-direction:column;gap:12px">
<b style="font-size:16px">Install app?</b><div style="display:flex;align-items:center;gap:12px">{tile(served, size=40, uid='ci')}<div><b style="display:block;font-size:14px">Timezone Pie</b><span style="font-size:13px;color:#6B7280">timezonepie.com</span></div></div>
<div style="display:flex;justify-content:flex-end;gap:8px"><span style="padding:7px 14px;border-radius:999px;border:1px solid #CBD5E1;font-size:13px">Cancel</span><span style="padding:7px 14px;border-radius:999px;background:#3D7BD9;color:#fff;font-size:13px;font-weight:700">Install</span></div></div></div></div>''',
        '<b style="color:#EAF1FF">Desktop Chrome and Edge</b> show their own install button in the address bar, using the manifest’s name and icon. Our Settings row opens the same dialog.', 500)
def name_card():
    pts = ['<b>Timezone Pie</b> at <b>timezonepie.com</b>. The intro already says the zones are “spread out like slices of a pie”; the name makes the map the brand.',
           'Spell it as the domain does: <b>Timezone</b>, one word. App name “Timezone Pie” (12 letters) fits under a home-screen icon without being cut.',
           'Watch-outs: “pie” is heard as “pi” now and then; a WordPress plugin called Pie Calendar exists (different product). Neither looks like a blocker.',
           'Move the app to the new domain <b>before</b> anyone installs it: an installed app is tied to its address, so installs on time-finder.pig.workers.dev would not carry over.',
           'Share links keep their format: <b>timezonepie.com/app?zones=…</b>. Old workers.dev links redirect (301) with their query intact, so nothing already sent breaks.']
    lis = ''.join(f'<li style="margin:0 0 10px">{t}</li>' for t in pts)
    return f'''<div style="width:520px;align-self:stretch;border-radius:28px;background:#1D2B5A;padding:26px 28px;display:flex;flex-direction:column;gap:14px">
<div style="display:flex;align-items:center;gap:14px">{logo(64,'#1D2B5A')}<span style="font-size:34px;font-weight:900;letter-spacing:-.02em">timezone<span style="color:#F4A462"> pie</span></span></div>
<ul style="margin:0;padding-left:20px;font-size:16px;font-weight:700;color:#C9D6F0;line-height:1.45">{lis}</ul></div>'''
row1 = name_card() + phone('p1-settings-install.png', '<b style="color:#EAF1FF">Install app</b> sits in Settings, under Theme. It only shows when the browser can install, and never inside the installed app. No banners, no nagging.') + \
    phone('p2-ios-sheet.png', '<b style="color:#EAF1FF">iPhone and iPad.</b> Safari has no install button for sites to call, so the row opens three short steps for Add to Home Screen.') + \
    phone('p3-update.png', '<b style="color:#EAF1FF">A new version is ready.</b> When a new build is waiting, a toast offers Reload. It stays until tapped; otherwise the new version starts next time.') + \
    phone('p4-offline-calendar.png', '<b style="color:#EAF1FF">Offline.</b> Everything works without a connection except the three calendar rows that open a website: they grey out and say so. The .ics file and Copy still work.') + chrome_install()
row2 = splash() + shortcuts() + phone('p5-shortcut-search.png', '<b style="color:#EAF1FF">The “Add time zone” shortcut</b> opens straight into search (<code>/?open=search</code>).') + \
    fig(still(D + 'd1-window.png', (0, 0, 1440, 900), 1000)[0] ,
        '<b style="color:#EAF1FF">Installed on a computer.</b> The app opens in its own window. With Window Controls Overlay, our header becomes the title bar: drag it to move the window; Share and Settings move clear of the window buttons.', 1000)
body = head('Round 21 · Timezone Pie as an app (PWA)', f'Install it from the browser and it opens like an app: its own icon, its own window, works offline, remembers your zones. Working prototype with the new name, logo A and these states: {P21} (add #demo+pwa-ios, +pwa-android, +pwa-update, +pwa-offline or +pwa-window to the address to see each one).') + \
    f'<div style="display:flex;gap:26px;align-items:flex-start">{row1}</div><div style="display:flex;gap:26px;align-items:flex-start">{row2}</div>'
H = 1700
write('R21Pwa.dc.html', page('Timezone Pie — R21 · App (PWA)', 'family=Nunito:wght@600;700;800;900', frame(body, 2400, H), 2400, H))
print(H)
