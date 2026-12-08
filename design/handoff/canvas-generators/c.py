from gen import *

MOON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'
SLIDERS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>'

F = "Manrope, sans-serif"
S = dict(id="c", pref="#1E9C8E", stretch="#E59A2E", rest="#CDD6E1", blocked="#D14B45", sel="#1F2A37", band="rgba(30,156,142,0.12)",
         tick="#9AA8B8", label="#556274", ink="#1F2A37", ringtext="#1F2A37", halo="#FFFFFF", track="#EEF3F8", grid="#E3E9F0",
         mono=F, sans=F, gap=0.3, cap="round", w=24, big=40, bigw=800, max=440, rx=8)
R = rings(S)
TL, TLH = timeline(S, width=1000, rowh=26, compact=True)

PANEL = "background: rgba(255,255,255,0.82); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border: 1px solid rgba(255,255,255,0.95); border-radius: 30px; box-shadow: 0 10px 30px rgba(40,70,100,0.08)"

BG = '''<svg aria-hidden="true" viewBox="0 0 1440 1040" preserveAspectRatio="xMidYMid slice" style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none">
<rect width="1440" height="1040" fill="#E1EDF6"/><circle cx="1210" cy="170" r="260" fill="#F8E7D3"/><circle cx="1210" cy="170" r="150" fill="#FBEFE2"/>
<path d="M0 760 Q 720 600 1440 760 V1040 H0Z" fill="#D3E4F0"/><path d="M0 880 Q 720 770 1440 880 V1040 H0Z" fill="#C8DCEA"/>
</svg>'''

nav = "".join(
    f'<button style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; font-weight: 700; font-size: 14px; {"background: #1F2A37; color: #FFFFFF" if n == "Rings" else "background: transparent; color: #3A4757"}"{" aria-pressed=\"true\"" if n == "Rings" else ""}>{icon(n)}{n}</button>'
    for n in ICONS)

def team(name, city, zone, local, col, state, tag=""):
    return f'''<div style="flex: 1 1 240px; min-width: 0; padding: 16px 18px; {PANEL}; border-radius: 26px; display: flex; flex-direction: column; gap: 6px">
<div style="display: flex; align-items: center; gap: 8px"><span style="width: 12px; height: 12px; border-radius: 999px; background: {col}"></span><span style="font-weight: 800; font-size: 15px">{name}</span><span style="font-size: 13px; color: #556274">{city}</span>{tag}</div>
<div style="font-size: 26px; font-weight: 800; letter-spacing: -0.01em">{local}</div>
<div style="font-size: 13px; color: #556274">{zone}</div>
<div style="font-size: 13px; font-weight: 700; color: #3A4757">{state}</div>
</div>'''

teams = (team("Pacific", "Los Angeles", "Mon 7 Dec · PST UTC−8", "7:00 AM", "#E59A2E", "Stretch 15 min · 2 h before work")
         + team("Eastern", "New York", "Mon 7 Dec · EST UTC−5", "10:00 AM", "#1E9C8E", "Preferred 15 min", '<span style="margin-left: auto; padding: 3px 10px; border-radius: 999px; background: #D9F0EC; color: #17675E; font-size: 12px; font-weight: 800">Best fit</span>')
         + team("India", "Kolkata", "Mon 7 Dec · IST UTC+5:30", "8:30 PM", "#E59A2E", "Stretch 15 min · 3 h 30 min after work"))

legend = "".join(
    f'<span style="display: flex; align-items: center; gap: 6px"><span style="width: 16px; height: 10px; border-radius: 999px; background: {c}"></span>{t}</span>'
    for c, t in [("#1E9C8E", "Preferred"), ("#E59A2E", "Stretch"), ("#CDD6E1", "Rest"), ("repeating-linear-gradient(45deg,#D14B45 0 3px,#FFFFFF 3px 5px)", "Blocked")])

body = f'''<div style="position: relative; overflow: hidden; min-height: 1200px; box-sizing: border-box; padding: 22px clamp(16px, 3vw, 40px) 40px; color: #1F2A37; font-family: Manrope, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
{BG}
<header style="position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 14px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 20px"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#FFFFFF"/><circle cx="16" cy="16" r="14" fill="none" stroke="#1F2A37" stroke-width="2"/><path d="M16 16V4A12 12 0 0 1 24.5 7.5Z" fill="#E59A2E"/></svg>Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 2px; padding: 4px; margin-left: auto; {PANEL}; border-radius: 999px">{nav}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch to dark theme" style="width: 44px; height: 44px; border: 0; border-radius: 999px; {PANEL}; border-radius: 999px; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 44px; height: 44px; border: 0; {PANEL}; border-radius: 999px; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<main style="position: relative; display: flex; flex-direction: column; gap: 18px">
<div style="display: flex; flex-wrap: wrap; gap: 18px; align-items: stretch">
<section aria-label="Rings view" style="flex: 1 1 420px; min-width: 0; box-sizing: border-box; padding: 22px; {PANEL}; display: flex; flex-direction: column; gap: 12px; justify-content: center">
{R}
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; font-size: 12px; font-weight: 700; color: #3A4757">{legend}</div>
</section>
<section aria-label="Recommendation" style="flex: 999 1 520px; min-width: 0; box-sizing: border-box; padding: 30px 32px; {PANEL}; display: flex; flex-direction: column; gap: 16px">
<div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center"><span style="padding: 5px 12px; border-radius: 999px; background: #FCEBD2; color: #6B4209; font-size: 12px; font-weight: 800">No common preferred time</span><span style="font-size: 13px; color: #556274">Example teams, not yours · <button style="border: 0; background: none; padding: 0; font: inherit; font-weight: 800; color: #1F2A37; text-decoration: underline">Clear and start fresh</button></span></div>
<h1 style="margin: 0; font-size: 40px; line-height: 1.1; font-weight: 800; letter-spacing: -0.02em">10:00 AM ET works for everyone, just.</h1>
<p style="margin: 0; font-size: 16px; line-height: 1.55; color: #3A4757; max-width: 620px">These three teams never share preferred hours. The only window inside everyone's acceptable hours is 10:00–10:30 AM ET, and its two 15-minute starts tie on fit, so the earlier one comes first. Pacific and India each spend 15 minutes outside preferred hours.</p>
<div style="display: flex; flex-wrap: wrap; gap: 10px">
<button aria-pressed="true" style="flex: 1 1 220px; min-height: 64px; padding: 10px 18px; border: 2px solid #1F2A37; border-radius: 22px; background: #1F2A37; color: #FFFFFF; text-align: left"><span style="display: block; font-size: 17px; font-weight: 800">#1 · 10:00–10:15 AM ET</span><span style="display: block; font-size: 12px; color: #CBD5E1">15:00 UTC · pref 15 · stretch 30</span></button>
<button style="flex: 1 1 220px; min-height: 64px; padding: 10px 18px; border: 2px solid #C7D3DF; border-radius: 22px; background: #FFFFFF; text-align: left"><span style="display: block; font-size: 17px; font-weight: 800">#2 · 10:15–10:30 AM ET</span><span style="display: block; font-size: 12px; color: #556274">15:15 UTC · same fit, later</span></button>
</div>
<div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: auto">
<button style="min-height: 48px; padding: 0 22px; border: 0; border-radius: 999px; background: #1E9C8E; color: #FFFFFF; font-weight: 800; font-size: 14px">Copy summary</button><button style="min-height: 48px; padding: 0 22px; border: 2px solid #1F2A37; border-radius: 999px; background: transparent; font-weight: 800; font-size: 14px">Export .ics</button><button style="min-height: 48px; padding: 0 22px; border: 2px solid #1F2A37; border-radius: 999px; background: transparent; font-weight: 800; font-size: 14px">Share setup</button>
<span style="font-size: 12px; color: #556274; flex: 1 1 200px">Based on working schedules, not real calendars.</span>
</div>
</section>
</div>
<div style="display: flex; flex-wrap: wrap; gap: 14px">{teams}<button style="flex: 0 1 140px; min-height: 120px; border: 2px dashed #9AA8B8; border-radius: 26px; background: rgba(255,255,255,0.5); font-weight: 800; font-size: 15px; color: #3A4757">+ Add team</button></div>
<section aria-label="Timeline" style="box-sizing: border-box; padding: 18px 22px; {PANEL}; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px"><h2 style="margin: 0; font-size: 15px; font-weight: 800">Mon 7 Dec · each team's local hours</h2>
<span style="margin-left: auto; font-size: 13px; color: #556274">Reference: Eastern · Duration 15 min · Every 15 min</span>
<label for="tfc-time" style="font-size: 13px; font-weight: 700">Start</label><input id="tfc-time" type="time" value="10:00" style="min-height: 40px; padding: 0 10px; border: 2px solid #C7D3DF; border-radius: 12px; background: #FFFFFF; font: inherit; font-weight: 800"></div>
<div style="overflow-x: auto">{TL}</div>
</section>
</main>
</div>'''

write("Daybreak.dc.html", page("Time Finder — C · Daybreak hybrid", "family=Manrope:wght@500;600;700;800", body, 1440, 1200))
