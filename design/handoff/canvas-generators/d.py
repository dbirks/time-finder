from gen import *

MONO = "'IBM Plex Mono', monospace"
SANS = "'IBM Plex Sans', sans-serif"
S = dict(id="d", pref="#0E7C6B", stretch="#E0A030", rest="#E4E4DE", blocked="#C0392B", sel="#111316", band="rgba(17,19,22,0.06)",
         tick="#9A9A92", label="#5C5F66", ink="#111316", ringtext="#111316", halo="#FFFFFF", grid="#E6E6E0",
         mono=MONO, sans=SANS, gap=0, cap="butt", w=22, big=30, bigw=500, bigfont=MONO, max=300, rx=0,
         radii=[208, 176, 144])
R = rings(S)
TL, TLH = timeline(S, width=1200, rowh=40)

RULE = "border: 1px solid #D6D6CF"
nav = "".join(
    f'<button style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; border: 0; border-bottom: 2px solid {"#111316" if n == "Timeline" else "transparent"}; background: transparent; font-family: {SANS}; font-size: 14px; font-weight: {600 if n == "Timeline" else 400}; color: {"#111316" if n == "Timeline" else "#5C5F66"}"{" aria-pressed=\"true\"" if n == "Timeline" else ""}>{icon(n, 16)}{n}</button>'
    for n in ["Timeline", "Rings", "Polar", "Globe", "Map"])

def field(id_, label, control):
    return f'<div style="display: flex; flex-direction: column; gap: 4px; flex: 1 1 150px; min-width: 0"><label for="{id_}" style="font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #5C5F66">{label}</label>{control}</div>'

CTRL = f"min-height: 44px; box-sizing: border-box; width: 100%; padding: 0 10px; {RULE}; border-radius: 0; background: #FFFFFF; font-family: {MONO}; font-size: 14px; color: #111316"
controls = (field("tfd-zone", "Reference zone", f'<select id="tfd-zone" style="{CTRL}"><option>America/New_York · ET</option></select>')
            + field("tfd-date", "Date", f'<input id="tfd-date" type="date" value="2026-12-07" style="{CTRL}">')
            + field("tfd-start", "Start (ET)", f'<input id="tfd-start" type="time" value="10:00" style="{CTRL}">')
            + field("tfd-dur", "Duration", f'<select id="tfd-dur" style="{CTRL}"><option>15 min</option></select>')
            + field("tfd-step", "Search step", f'<select id="tfd-step" style="{CTRL}"><option>15 min</option></select>'))

TH = f"text-align: left; padding: 8px 10px; font-family: {SANS}; font-size: 11px; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; color: #5C5F66; border-bottom: 1px solid #111316"
TD = f"padding: 10px; border-bottom: 1px solid #E6E6E0; font-family: {MONO}; font-size: 13px; white-space: nowrap"

def sw(c):
    return f'<span style="display: inline-block; width: 10px; height: 10px; margin-right: 6px; background: {c}; vertical-align: -1px"></span>'

cands = f'''<table style="width: 100%; border-collapse: collapse">
<thead><tr><th style="{TH}">#</th><th style="{TH}">ET</th><th style="{TH}">UTC</th><th style="{TH}">Pref</th><th style="{TH}">Stretch</th><th style="{TH}">Max</th><th style="{TH}"><span style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Select</span></th></tr></thead>
<tbody>
<tr style="background: #F1F1EC"><td style="{TD}">1</td><td style="{TD}; font-weight: 600">10:00–10:15</td><td style="{TD}">15:00Z</td><td style="{TD}">15</td><td style="{TD}">30</td><td style="{TD}">15</td><td style="{TD}"><button aria-pressed="true" style="min-height: 36px; padding: 0 12px; border: 1px solid #111316; background: #111316; color: #FFFFFF; font-family: {SANS}; font-size: 13px">Selected</button></td></tr>
<tr><td style="{TD}">2</td><td style="{TD}">10:15–10:30</td><td style="{TD}">15:15Z</td><td style="{TD}">15</td><td style="{TD}">30</td><td style="{TD}">15</td><td style="{TD}"><button style="min-height: 36px; padding: 0 12px; border: 1px solid #111316; background: #FFFFFF; font-family: {SANS}; font-size: 13px">Select</button></td></tr>
</tbody></table>'''

impact = f'''<table style="width: 100%; border-collapse: collapse">
<thead><tr><th style="{TH}">Team</th><th style="{TH}">Zone</th><th style="{TH}">Local</th><th style="{TH}">Minutes</th><th style="{TH}">From work</th></tr></thead>
<tbody>
<tr><td style="{TD}; font-family: {SANS}; font-weight: 600">Pacific</td><td style="{TD}">PST −08:00</td><td style="{TD}; white-space: normal">Mon 7 Dec<br>07:00–07:15</td><td style="{TD}">{sw("#E0A030")}stretch 15</td><td style="{TD}">2 h before</td></tr>
<tr><td style="{TD}; font-family: {SANS}; font-weight: 600">Eastern <span style="margin-left: 4px; padding: 1px 6px; border: 1px solid #0E7C6B; color: #0B6457; font-size: 11px; font-weight: 600">Best fit</span></td><td style="{TD}">EST −05:00</td><td style="{TD}; white-space: normal">Mon 7 Dec<br>10:00–10:15</td><td style="{TD}">{sw("#0E7C6B")}preferred 15</td><td style="{TD}">inside</td></tr>
<tr><td style="{TD}; font-family: {SANS}; font-weight: 600">India</td><td style="{TD}">IST +05:30</td><td style="{TD}; white-space: normal">Mon 7 Dec<br>20:30–20:45</td><td style="{TD}">{sw("#E0A030")}stretch 15</td><td style="{TD}">3 h 30 after</td></tr>
</tbody></table>'''

legend = "".join(f'<span style="display: flex; align-items: center; gap: 6px"><span style="width: 14px; height: 14px; background: {c}"></span>{t}</span>'
                 for c, t in [("#0E7C6B", "Preferred 09–17"), ("#E0A030", "Stretch 07–21"), ("#E4E4DE; outline: 1px solid #C9C9C1", "Rest"), ("repeating-linear-gradient(45deg,#C0392B 0 3px,#FFFFFF 3px 5px)", "Blocked")])

body = f'''<div style="min-height: 1000px; box-sizing: border-box; padding: 0 clamp(16px, 3vw, 40px) 40px; background: #FAFAF7; color: #111316; font-family: {SANS}; display: flex; flex-direction: column; gap: 22px">
<header style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px; border-bottom: 1px solid #111316; padding-top: 18px">
<div style="display: flex; align-items: baseline; gap: 10px; padding-bottom: 10px"><span style="font-family: {MONO}; font-weight: 600; font-size: 18px; letter-spacing: 0.04em">TIME FINDER</span><span style="font-family: {MONO}; font-size: 12px; color: #5C5F66">tzdb [loaded version]</span></div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; margin-left: auto">{nav}</nav>
<div style="display: flex; gap: 0; padding-bottom: 6px"><button style="min-height: 36px; padding: 0 12px; {RULE}; background: #FFFFFF; font-family: {SANS}; font-size: 13px">Light / Dark</button><button style="min-height: 36px; padding: 0 12px; {RULE}; border-left: 0; background: #FFFFFF; font-family: {SANS}; font-size: 13px">Settings</button></div>
</header>
<div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end">{controls}
<div style="flex: 2 1 260px; min-width: 0; padding: 10px 12px; border: 1px dashed #9A9A92; font-size: 13px; line-height: 1.4; color: #3A3D42">Example data: Pacific, Eastern, India. <button style="border: 0; background: none; padding: 0; font: inherit; font-weight: 600; text-decoration: underline">Clear</button></div></div>
<section aria-label="Timeline view" style="display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 14px"><h1 style="margin: 0; font-size: 28px; font-weight: 600; letter-spacing: -0.01em">Mon 7 Dec 2026 · 10:00–10:15 ET</h1><span style="font-family: {MONO}; font-size: 13px; color: #5C5F66">15:00–15:15Z · selected · rank 1 of 2</span></div>
<div style="overflow-x: auto; background: #FFFFFF; {RULE}; padding: 14px 14px 8px">{TL}</div>
<div style="display: flex; flex-wrap: wrap; gap: 18px; font-size: 12px; color: #3A3D42">{legend}<span style="display: flex; align-items: center; gap: 6px"><span style="width: 14px; height: 14px; border: 1px dashed #111316"></span>Acceptable to all</span><span style="display: flex; align-items: center; gap: 6px"><span style="width: 14px; height: 14px; border: 2px solid #111316"></span>Selected</span><span style="margin-left: auto">Small labels above each row are that team's local clock.</span></div>
</section>
<div style="display: flex; flex-wrap: wrap; gap: 22px; align-items: flex-start">
<section aria-label="Rings summary" style="flex: 0 1 300px; min-width: 0; background: #FFFFFF; {RULE}; padding: 14px; display: flex; flex-direction: column; gap: 8px"><h2 style="margin: 0; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase">Rings</h2>{R}</section>
<section aria-label="Ranked windows" style="flex: 1 1 400px; min-width: 0; display: flex; flex-direction: column; gap: 10px">
<div style="padding: 12px 14px; border-left: 0; background: #FFF6E3; {RULE}; border-color: #E0A030"><div style="font-weight: 600; font-size: 15px">No common preferred time.</div><div style="font-size: 13px; line-height: 1.45; color: #3A3D42; margin-top: 2px">10:00–10:30 ET is the only window acceptable to all three. Ranked by preferred minutes, then max stretch, then total stretch, then earliest. #1 and #2 tie on fit.</div></div>
<div style="overflow-x: auto">{cands}</div>
<div style="display: flex; flex-wrap: wrap; gap: 0"><button style="flex: 1; min-height: 44px; border: 1px solid #111316; background: #111316; color: #FFFFFF; font-family: {SANS}; font-size: 14px">Copy summary</button><button style="flex: 1; min-height: 44px; border: 1px solid #111316; border-left: 0; background: #FFFFFF; font-family: {SANS}; font-size: 14px">Export .ics</button><button style="flex: 1; min-height: 44px; border: 1px solid #111316; border-left: 0; background: #FFFFFF; font-family: {SANS}; font-size: 14px">Share config</button></div>
</section>
<section aria-label="Impact by team" style="flex: 1 1 460px; min-width: 0; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; align-items: center; justify-content: space-between"><h2 style="margin: 0; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase">Impact by team</h2><button style="min-height: 36px; padding: 0 12px; {RULE}; background: #FFFFFF; font-family: {SANS}; font-size: 13px">+ Add team</button></div>
<div style="overflow-x: auto">{impact}</div>
<p style="margin: 0; font-size: 12px; line-height: 1.5; color: #5C5F66">Most outside preferred: Pacific, India (tie, 15 min). "From work" is clock distance to the preferred window, shown separately from minutes outside it. Schedules only; no calendar data.</p>
</section>
</div>
</div>'''

write("Instrument.dc.html", page("Time Finder — D · Instrument", "family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600", body, 1440, 1000))
