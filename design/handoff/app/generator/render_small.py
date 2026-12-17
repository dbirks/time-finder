"""Render each concept as real small PNGs (48, 32, 16 px) and as full icon PNGs for the board."""
import asyncio, sys
sys.path.insert(0, '/home/claude/r21/logo')
from logos import CONCEPTS, tile
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(device_scale_factor=1)
        for L, name, fn, _ in CONCEPTS:
            for s in (48, 32, 16):
                await pg.set_viewport_size({'width': s, 'height': s})
                await pg.set_content(f'<html><body style="margin:0;background:transparent">{tile(fn, size=s, uid=L + str(s))}</body></html>')
                await pg.screenshot(path=f'small_{L}_{s}.png', omit_background=True)
        await b.close()
asyncio.run(main())
