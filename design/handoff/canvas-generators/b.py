from gen import *

SUN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
SLIDERS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>'

MONO = "'JetBrains Mono', monospace"
S = dict(pref="#3DC9B0", stretch="#F3B34C", rest="#2E3A52", blocked="#E5534B", sel="#FFFFFF", band="rgba(255,255,255,0.10)",
         tick="#4A5770", label="#A9B4C6", ink="#EAF0F8", ringtext="#EAF0F8", halo="#0E1524", track="rgba(255,255,255,0.04)",
         mono=MONO, sans="Inter, sans-serif", gap=0.12, cap="butt", w=24, big=44, bigw=500, bigfont=MONO, max=600)
R = rings(S)

PANEL = "background: rgba(16, 24, 40, 0.86); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid rgba(255,255,255,0.10); border-radius: 18px"

stars = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" opacity="{o}"/>' for x, y, r, o in [
    (80, 120, 1.2, .5), (260, 60, .8, .4), (420, 190, 1, .35), (700, 80, 1.4, .5), (930, 150, .8, .4), (1120, 50, 1.1, .45), (1300, 210, .9, .35),
    (1380, 110, 1.3, .5), (160, 420, .9, .3), (600, 360, .8, .3), (1220, 400, 1, .35), (40, 700, 1.1, .4), (360, 820, .8, .3), (1000, 300, .7, .3)])
BG = f'''<svg aria-hidden="true" viewBox="0 0 1440 1040" preserveAspectRatio="xMidYMid slice" style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none">
{stars}
<g fill="none" stroke="#7FA6D9" stroke-opacity="0.16" stroke-width="1"><circle cx="1180" cy="1120" r="520"/><ellipse cx="1180" cy="1120" rx="200" ry="520"/><ellipse cx="1180" cy="1120" rx="380" ry="520"/><path d="M660 1120h1040M700 900q480 -70 960 0M760 720q420 -60 840 0"/></g>
<path d="M-40 1040 Q 720 820 1480 1040" fill="none" stroke="#3DC9B0" stroke-opacity="0.18" stroke-width="2"/>
</svg>'''

nav = "".join(
    f'<button style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; border: 1px solid {"rgba(255,255,255,0.55)" if n == "Rings" else "transparent"}; border-radius: 12px; background: {"rgba(255,255,255,0.10)" if n == "Rings" else "transparent"}; color: {"#FFFFFF" if n == "Rings" else "#A9B4C6"}; font-size: 14px; font-weight: 500"{" aria-pressed=\"true\"" if n == "Rings" else ""}>{icon(n)}{n}</button>'
    for n in ICONS)

def field(label, value):
    return f'<button style="display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 0 14px; border: 1px solid rgba(255,255,255,0.10); border-radius: 12px; background: rgba(255,255,255,0.04); text-align: left"><span style="font-size: 13px; color: #A9B4C6">{label}</span><span style="font-size: 14px; font-weight: 600">{value}</span></button>'

def team(name, zone, local, col, state, extra=""):
    return f'''<div style="padding: 12px 14px; border-radius: 14px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); display: flex; flex-direction: column; gap: 4px">
<div style="display: flex; align-items: center; gap: 8px"><span style="width: 10px; height: 10px; border-radius: 2px; background: {col}"></span><span style="font-weight: 600; font-size: 15px">{name}</span>{extra}<button aria-label="Edit {name} schedule" style="margin-left: auto; width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; color: #A9B4C6; font-size: 18px; line-height: 1">⋯</button></div>
<div style="font-size: 12px; color: #A9B4C6">{zone}</div>
<div style="display: flex; justify-content: space-between; align-items: baseline"><span style="font-family: {MONO}; font-size: 16px">{local}</span><span style="font-size: 12px; color: #C9D3E2">{state}</span></div>
</div>'''

teams = (team("Pacific", "Los Angeles · PST UTC−8 · Mon 7 Dec", "07:00–07:15", "#F3B34C", "Stretch 15 · 2 h before work")
         + team("Eastern", "New York · EST UTC−5 · Mon 7 Dec", "10:00–10:15", "#3DC9B0", "Preferred 15", '<span style="padding: 1px 8px; border-radius: 6px; background: rgba(61,201,176,0.18); color: #8EE6D6; font-size: 11px; font-weight: 600">Best fit</span>')
         + team("India", "Kolkata · IST UTC+5:30 · Mon 7 Dec", "20:30–20:45", "#F3B34C", "Stretch 15 · 3 h 30 after work"))

def cand(rank, et, utc, sel):
    b = "border: 1px solid #FFFFFF; background: rgba(255,255,255,0.10)" if sel else "border: 1px solid rgba(255,255,255,0.10); background: transparent"
    return f'<button style="display: grid; grid-template-columns: 28px 1fr; gap: 2px 8px; width: 100%; padding: 12px 14px; border-radius: 12px; text-align: left; {b}"{" aria-pressed=\"true\"" if sel else ""}><span style="font-family: {MONO}; font-size: 13px; color: #A9B4C6; grid-row: span 2">#{rank}</span><span style="font-family: {MONO}; font-size: 17px">{et} <span style="font-size: 12px; color: #A9B4C6">ET</span></span><span style="font-size: 12px; color: #A9B4C6">{utc} UTC · pref 15 · stretch 30 · max 15</span></button>'

legend = "".join(
    f'<span style="display: flex; align-items: center; gap: 6px"><span style="width: 14px; height: 14px; border-radius: 3px; background: {c}"></span>{t}</span>'
    for c, t in [("#3DC9B0", "Preferred"), ("#F3B34C", "Stretch"), ("#2E3A52; outline: 1px solid #4A5770", "Rest"), ("repeating-linear-gradient(45deg,#E5534B 0 3px,#0E1524 3px 5px)", "Blocked")])

body = f'''<div style="position: relative; overflow: hidden; min-height: 1040px; box-sizing: border-box; padding: 22px clamp(16px, 3vw, 36px) 36px; background: #0A101C; color: #EAF0F8; font-family: Inter, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
{BG}
<header style="position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 8px 10px 8px 16px; {PANEL}">
<div style="display: flex; align-items: center; gap: 10px; font-family: 'Space Grotesk', sans-serif; font-weight: 600; font-size: 19px; letter-spacing: -0.01em"><svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12" fill="none" stroke="#EAF0F8" stroke-width="1.5"/><circle cx="14" cy="14" r="7" fill="none" stroke="#3DC9B0" stroke-width="1.5"/><path d="M14 14V2" stroke="#FFFFFF" stroke-width="2"/></svg>Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 2px; margin: 0 auto">{nav}</nav>
<div style="display: flex; gap: 6px"><button aria-label="Switch to light theme" style="width: 44px; height: 44px; border: 1px solid rgba(255,255,255,0.12); border-radius: 12px; background: transparent; display: grid; place-items: center">{SUN}</button><button aria-label="Settings" style="width: 44px; height: 44px; border: 1px solid rgba(255,255,255,0.12); border-radius: 12px; background: transparent; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<main style="position: relative; display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-start">
<aside aria-label="Teams and settings" style="flex: 1 1 300px; min-width: 0; max-width: 100%; box-sizing: border-box; padding: 18px; {PANEL}; display: flex; flex-direction: column; gap: 10px">
<div style="padding: 10px 12px; border-radius: 12px; background: rgba(243,179,76,0.12); border: 1px solid rgba(243,179,76,0.35); font-size: 13px; line-height: 1.45; color: #F6D9A6">Example teams, not yours. <button style="border: 0; background: none; padding: 0; color: #FFFFFF; font-weight: 600; text-decoration: underline">Clear and start fresh</button></div>
{field("Reference", "Eastern · New York")}{field("Date", "Mon 7 Dec 2026")}{field("Duration", "15 min")}{field("Search", "Whole day · 15 min steps")}
<div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px"><h2 style="margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 16px; font-weight: 600">Teams · 3</h2><button style="min-height: 36px; padding: 0 12px; border: 1px solid rgba(255,255,255,0.25); border-radius: 10px; background: transparent; font-size: 13px">+ Add</button></div>
{teams}
</aside>
<section aria-label="Rings view" style="flex: 999 1 520px; min-width: 0; display: flex; flex-direction: column; gap: 14px; align-items: center">
<div style="width: 100%; box-sizing: border-box; padding: 18px; border-radius: 50%; max-width: 640px">{R}</div>
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; padding: 10px 16px; font-size: 12px; color: #C9D3E2; {PANEL}">{legend}<span style="display: flex; align-items: center; gap: 6px"><span style="width: 14px; height: 14px; border: 1px dashed #FFFFFF; border-radius: 3px"></span>Works for everyone</span></div>
<div style="width: 100%; max-width: 640px; box-sizing: border-box; display: flex; align-items: center; gap: 12px; padding: 10px 14px; {PANEL}">
<label for="tfb-slider" style="font-size: 13px; color: #A9B4C6">Start</label>
<input id="tfb-slider" type="range" min="0" max="1425" step="15" value="600" style="flex: 1; min-width: 160px; accent-color: #FFFFFF">
<label for="tfb-time" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Start time, Eastern</label>
<input id="tfb-time" type="time" value="10:00" style="min-height: 44px; padding: 0 10px; border: 1px solid rgba(255,255,255,0.2); border-radius: 10px; background: #0E1524; color: #EAF0F8; font-family: {MONO}; font-size: 15px; color-scheme: dark">
</div>
</section>
<aside aria-label="Recommendations" style="flex: 1 1 320px; min-width: 0; box-sizing: border-box; padding: 20px; {PANEL}; display: flex; flex-direction: column; gap: 12px">
<div style="font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #F3B34C; font-weight: 600">No common preferred time</div>
<h2 style="margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 22px; line-height: 1.25; font-weight: 600">Only 10:00–10:30 AM ET is acceptable to every team</h2>
<p style="margin: 0; font-size: 14px; line-height: 1.55; color: #C9D3E2">Preferred hours never overlap across these three. Both starts below tie on fit; the earlier is listed first.</p>
{cand(1, "10:00–10:15", "15:00", True)}{cand(2, "10:15–10:30", "15:15", False)}
<dl style="margin: 4px 0 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; font-size: 13px"><dt style="color: #A9B4C6">Best fit</dt><dd style="margin: 0">Eastern</dd><dt style="color: #A9B4C6">Most outside preferred</dt><dd style="margin: 0">Pacific, India · tie at 15 min</dd><dt style="color: #A9B4C6">Based on</dt><dd style="margin: 0">Working schedules, not calendars</dd></dl>
<div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px"><button style="flex: 1; min-height: 44px; border: 0; border-radius: 10px; background: #FFFFFF; color: #0A101C; font-weight: 600; font-size: 14px">Copy summary</button><button style="flex: 1; min-height: 44px; border: 1px solid rgba(255,255,255,0.3); border-radius: 10px; background: transparent; font-size: 14px">Export .ics</button><button style="flex: 1; min-height: 44px; border: 1px solid rgba(255,255,255,0.3); border-radius: 10px; background: transparent; font-size: 14px">Share</button></div>
</aside>
</main>
</div>'''

write("Glass.dc.html", page("Time Finder — B · Smoky glass", "family=Inter:wght@400;500;600&amp;family=Space+Grotesk:wght@500;600&amp;family=JetBrains+Mono:wght@400;500", body, 1440, 1040))
