from gen import *
import json

MOON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'
SLIDERS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>'

S = dict(pref="#2E9C89", stretch="#EBA23A", rest="#D5D9DF", blocked="#C8423D", sel="#2D2924", band="rgba(46,156,137,0.10)",
         tick="#BDB3A6", label="#675F57", ink="#2D2924", ringtext="#2D2924", halo="#FFFCF7", track="#F1EBE2",
         mono="Nunito, sans-serif", sans="Nunito, sans-serif", gap=0.35, cap="round", w=26, big=42, bigw=800)

R = rings(S)

nav = "".join(
    f'<button style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border: 0; border-radius: 999px; font-weight: 700; font-size: 14px; {"background: #2D2924; color: #FFFCF7" if n == "Rings" else "background: transparent; color: #4A433C"}"{" aria-pressed=\"true\"" if n == "Rings" else ""}>{icon(n)}{n}</button>'
    for n in ICONS)

def chip(label, value):
    return f'<button style="display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: 56px; padding: 8px 18px; border: 0; border-radius: 20px; background: #FFFCF7; box-shadow: 0 2px 0 #E3D9CC; text-align: left"><span style="font-size: 12px; font-weight: 700; color: #675F57">{label}</span><span style="font-size: 15px; font-weight: 800">{value}</span></button>'

def team(name, city, zone, local, kind, kcol, ktext, note, best=""):
    return f'''<div style="display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 22px; background: #FFFCF7; box-shadow: 0 2px 0 #E3D9CC">
<div style="width: 14px; height: 44px; border-radius: 999px; background: {kcol}; flex: none"></div>
<div style="flex: 1; min-width: 0"><div style="font-weight: 800; font-size: 15px">{name} <span style="font-weight: 600; color: #675F57">· {city}</span></div><div style="font-size: 13px; color: #675F57">{zone}</div><div style="font-size: 13px; color: #4A433C; margin-top: 2px">{note}</div></div>
<div style="text-align: right; flex: none"><div style="font-weight: 800; font-size: 17px">{local}</div><div style="font-size: 12px; font-weight: 700; color: #4A433C">{ktext}</div>{best}</div>
</div>'''

teams = (team("Pacific", "Los Angeles", "PST · UTC−8 · Mon 7 Dec", "7:00–7:15 AM", "stretch", "#EBA23A", "Stretch · 15 min", "Starts 2 h before work")
         + team("Eastern", "New York", "EST · UTC−5 · Mon 7 Dec", "10:00–10:15 AM", "pref", "#2E9C89", "Preferred · 15 min", "Inside working hours", '<div style="margin-top: 4px; display: inline-block; padding: 2px 10px; border-radius: 999px; background: #DDF0EC; color: #1E6B5E; font-size: 12px; font-weight: 800">Best fit</div>')
         + team("India", "Kolkata", "IST · UTC+5:30 · Mon 7 Dec", "8:30–8:45 PM", "stretch", "#EBA23A", "Stretch · 15 min", "Starts 3 h 30 min after work"))

def cand(rank, et, utc, sel):
    st = "background: #2D2924; color: #FFFCF7" if sel else "background: #F4EFE8; color: #2D2924"
    sub = "#D8D0C6" if sel else "#675F57"
    return f'<button style="display: flex; align-items: center; gap: 14px; width: 100%; min-height: 60px; padding: 10px 16px; border: 0; border-radius: 18px; text-align: left; {st}"{" aria-pressed=\"true\"" if sel else ""}><span style="font-weight: 800; font-size: 13px; width: 22px">#{rank}</span><span style="flex: 1"><span style="display: block; font-weight: 800; font-size: 16px">{et} ET</span><span style="display: block; font-size: 12px; color: {sub}">{utc} · pref 15 · stretch 30</span></span></button>'

legend = "".join(
    f'<span style="display: flex; align-items: center; gap: 6px"><span style="width: 18px; height: 10px; border-radius: 999px; background: {c}"></span>{t}</span>'
    for c, t in [("#2E9C89", "Preferred"), ("#EBA23A", "Stretch"), ("#D5D9DF", "Rest"), ("repeating-linear-gradient(45deg,#C8423D 0 3px,#FFFCF7 3px 5px)", "Blocked")])

body = f'''<div style="min-height: 1180px; box-sizing: border-box; padding: 24px clamp(16px, 3vw, 40px) 40px; background: #F4EFE8; color: #2D2924; font-family: Nunito, system-ui, sans-serif; display: flex; flex-direction: column; gap: 18px">
<header style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 20px"><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="#FFFCF7" stroke="#2D2924" stroke-width="2"/><path d="M17 17V5A12 12 0 0 1 26.5 9.7Z" fill="#2E9C89"/><circle cx="17" cy="17" r="2.5" fill="#2D2924"/></svg>Time Finder</div>
<nav aria-label="Views" style="display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: 999px; background: #EAE2D7; margin-left: auto">{nav}</nav>
<div style="display: flex; gap: 8px"><button aria-label="Switch to dark theme" style="width: 44px; height: 44px; border: 0; border-radius: 999px; background: #FFFCF7; display: grid; place-items: center">{MOON}</button><button aria-label="Settings" style="width: 44px; height: 44px; border: 0; border-radius: 999px; background: #FFFCF7; display: grid; place-items: center">{SLIDERS}</button></div>
</header>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 10px 10px 10px 20px; border-radius: 999px; background: #FBE7C6; color: #5A3D0C; font-size: 14px; font-weight: 700"><span style="flex: 1; min-width: 240px">This is an example with three sample teams. They aren't yours yet.</span><button style="min-height: 40px; padding: 0 18px; border: 0; border-radius: 999px; background: #2D2924; color: #FFFCF7; font-weight: 800; font-size: 14px">Clear and start fresh</button></div>
<div style="display: flex; flex-wrap: wrap; gap: 10px">{chip("Reference zone", "Eastern · New York")}{chip("Date", "Mon 7 Dec 2026")}{chip("Duration", "15 min")}{chip("Search", "Whole day, every 15 min")}</div>
<main style="display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start">
<section aria-label="Rings view" style="flex: 999 1 560px; min-width: 0; box-sizing: border-box; padding: 24px; border-radius: 36px; background: #FFFCF7; box-shadow: 0 3px 0 #E3D9CC; display: flex; flex-direction: column; gap: 16px">
{R}
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 18px; font-size: 13px; font-weight: 700; color: #4A433C">{legend}<span style="display: flex; align-items: center; gap: 6px"><span style="width: 18px; height: 10px; border: 1.5px dashed #2D2924; border-radius: 3px"></span>Works for everyone</span></div>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 22px; background: #F4EFE8">
<label for="tfa-slider" style="font-size: 13px; font-weight: 800">Meeting start</label>
<input id="tfa-slider" type="range" min="0" max="1425" step="15" value="600" style="flex: 1; min-width: 180px; accent-color: #2D2924">
<label for="tfa-time" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Start time, Eastern</label>
<input id="tfa-time" type="time" value="10:00" style="min-height: 44px; padding: 0 12px; border: 2px solid #E3D9CC; border-radius: 14px; background: #FFFCF7; font: inherit; font-weight: 800">
</div>
</section>
<aside style="flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 16px">
<section aria-label="Recommendations" style="padding: 22px; border-radius: 32px; background: #FFFCF7; box-shadow: 0 3px 0 #E3D9CC; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; align-items: center; gap: 10px"><span style="padding: 4px 12px; border-radius: 999px; background: #FBE7C6; color: #5A3D0C; font-size: 12px; font-weight: 800">No common preferred time</span></div>
<h2 style="margin: 0; font-size: 22px; line-height: 1.25; font-weight: 800">One 30-minute window works for all three teams</h2>
<p style="margin: 0; font-size: 14px; line-height: 1.5; color: #4A433C">Their preferred hours never overlap. 10:00–10:30 AM ET stays inside everyone's acceptable hours. The two starts below tie on fit, so the earlier one is listed first.</p>
{cand(1, "10:00–10:15 AM", "15:00–15:15 UTC", True)}{cand(2, "10:15–10:30 AM", "15:15–15:30 UTC", False)}
<p style="margin: 0; font-size: 13px; color: #675F57">Most outside preferred hours: Pacific and India, tied at 15 min each. Based on schedules, not real calendars.</p>
</section>
<section aria-label="Team impact" style="display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; align-items: center; justify-content: space-between; padding: 0 6px"><h2 style="margin: 0; font-size: 17px; font-weight: 800">Teams</h2><button style="min-height: 40px; padding: 0 16px; border: 2px solid #2D2924; border-radius: 999px; background: transparent; font-weight: 800; font-size: 14px">+ Add team</button></div>
{teams}
</section>
<div style="display: flex; flex-wrap: wrap; gap: 8px"><button style="flex: 1; min-height: 48px; border: 0; border-radius: 999px; background: #2D2924; color: #FFFCF7; font-weight: 800; font-size: 14px">Copy summary</button><button style="flex: 1; min-height: 48px; border: 2px solid #2D2924; border-radius: 999px; background: transparent; font-weight: 800; font-size: 14px">Export .ics</button><button style="flex: 1; min-height: 48px; border: 2px solid #2D2924; border-radius: 999px; background: transparent; font-weight: 800; font-size: 14px">Share setup</button></div>
</aside>
</main>
</div>'''

write("Main.dc.html", page("Time Finder — A · Mochi", "family=Nunito:wght@600;700;800", body, 1440, 1180))

