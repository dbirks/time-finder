"""Build the app icon set for logo A (served slice). Output: design/handoff/app/. Re-run with another concept by changing FN."""
import asyncio, sys, os
sys.path.insert(0, __import__('os').path.dirname(__file__))
from logos import served, tile
from playwright.async_api import async_playwright
OUT = __import__('os').path.join(__import__('os').path.dirname(__file__), '..') + '/'
FN = served
BG = '#0D1530'
svgs = {
  'icon.svg': tile(FN, size=512, uid='i'),                                        # 'any': rounded navy tile
  'favicon.svg': tile(FN, size=32, uid='f', scale=1.08),
  'icon-maskable.svg': tile(FN, size=512, radius=0, scale=0.74, uid='m'),         # full-bleed; logo inside the 80% safe circle
  'icon-monochrome.svg': tile(FN, size=512, shape='none', mono='#FFFFFF', bg='#000000', scale=0.86, uid='o').replace('stroke="#000000"', 'stroke="transparent"').replace('fill="#000000"', 'fill="transparent"'),
  'apple-touch-icon.svg': tile(FN, size=180, radius=0, scale=0.84, uid='a'),       # iOS: square, opaque, iOS rounds the corners
}
# monochrome: gutters must be cut out, not drawn black -> use a mask
mono_inner = served(bg='#000000', mono='#FFFFFF')
svgs['icon-monochrome.svg'] = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs><mask id="mk" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><rect width="512" height="512" fill="#000"/><g transform="translate(35.8,35.8) scale(0.86)">{mono_inner}</g></mask></defs><rect width="512" height="512" fill="#FFFFFF" mask="url(#mk)"/></svg>'
for n, s in svgs.items(): open(OUT + n, 'w').write(s)
SEARCH = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="22" fill="#0D1530"/><g transform="translate(24,24) scale(2)" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></g></svg>'
ROWS = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="22" fill="#0D1530"/><g transform="translate(24,24) scale(2)" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></g></svg>'
OG = f'''<div style="width:1200px;height:630px;background:{BG};display:flex;align-items:center;gap:56px;padding:0 90px;box-sizing:border-box;font-family:Nunito;color:#EAF1FF">
{tile(FN, size=360, shape='none', uid='og', scale=1.12)}
<div style="display:flex;flex-direction:column;gap:18px"><div style="font-size:92px;font-weight:900;letter-spacing:-.03em;line-height:1">timezone<span style="color:#F4A462"> pie</span></div>
<div style="font-size:38px;font-weight:800;color:#A8B8D8;line-height:1.25">Find a good time to meet<br>with your team.</div></div></div>'''
import glob
A = '/home/claude/time-finder/apps/web/dist/client/assets/'
import base64
FF = ''.join(f"@font-face{{font-family:Nunito;font-weight:{w};src:url(data:font/woff2;base64,{base64.b64encode(open(glob.glob(A + f'nunito-latin-{w}-normal-*.woff2')[0],'rb').read()).decode()}) format('woff2')}}" for w in (800, 900))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        async def shot(html, w, h, out, transparent=False):
            await pg.set_viewport_size({'width': w, 'height': h})
            await pg.set_content(f'<html><head><style>{FF}body{{margin:0;background:transparent}}svg{{display:block}}</style></head><body>{html}</body></html>')
            await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(120)
            await pg.screenshot(path=OUT + out, omit_background=transparent)
        def sized(svg, s): return svg.replace('width="512" height="512"', f'width="{s}" height="{s}"', 1).replace('width="180" height="180"', f'width="{s}" height="{s}"', 1)
        for s in (192, 512):
            await shot(sized(svgs['icon.svg'], s), s, s, f'icon-{s}.png', True)
            await shot(sized(svgs['icon-maskable.svg'], s), s, s, f'icon-maskable-{s}.png')
        await shot(sized(svgs['icon-monochrome.svg'], 512), 512, 512, 'icon-monochrome-512.png', True)
        await shot(svgs['apple-touch-icon.svg'], 180, 180, 'apple-touch-icon.png')
        await shot(sized(svgs['favicon.svg'].replace('width="32" height="32"', 'width="512" height="512"'), 32), 32, 32, 'favicon-32.png', True)
        await shot(SEARCH, 96, 96, 'shortcut-search-96.png', True); await shot(ROWS, 96, 96, 'shortcut-compare-96.png', True)
        await shot(OG, 1200, 630, 'og-image.png')
        await b.close()
asyncio.run(main())
print(sorted(os.listdir(OUT)))
