import json, os, sys
P = sys.argv[1]
H = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
c = json.load(open(os.path.join(P, 'canvas.json')))
if not any(p['id'] == 'round4' for p in c['pages']):
    c['pages'].append({"id": "round4", "name": "Round 4 · Sky colors, map front and center, flow"})
c['launch'] = {"view": "canvas", "page": "round4"}
NEW = {
    "MoodyCenter.dc.html": {"x": 0, "y": 0, "w": 1440, "h": 1500, "title": "M · Moody, map front and center, cards both sides"},
    "DaylightCenter.dc.html": {"x": 1520, "y": 0, "w": 1440, "h": 1500, "title": "N · Daylight, bigger map, one side column"},
    "StartWithZones.dc.html": {"x": 0, "y": 1620, "w": 1440, "h": 1300, "title": "O · Flow step 1: type zones, no time yet"},
    "DragTheMeeting.dc.html": {"x": 1520, "y": 1620, "w": 1440, "h": 1300, "title": "P · Dial: drag the meeting on an ET clock"},
    "BarsHero.dc.html": {"x": 0, "y": 3040, "w": 1440, "h": 1200, "title": "Q · Day bars as the hero (dark)"},
    "Phone.dc.html": {"x": 1520, "y": 3040, "w": 390, "h": 1500, "title": "R · Phone"},
}
for k, v in NEW.items():
    if os.path.exists(os.path.join(P, k)):
        v = dict(v, page="round4", expand="fill", **H.get(k, {}))
        if k == "Phone.dc.html":
            v.pop("expand")
        c['boards'][k] = v
        if k not in c['order']:
            c['order'].append(k)
c['notes']['ttl4'] = {"x": 0, "y": -300, "text": "Time Finder · Round 4 · sky colors, map front and center, flow", "kind": "title1", "maxW": 2960, "page": "round4"}
c['notes']['brief4'] = {"x": 0, "y": -170, "w": 1300, "page": "round4", "fill": "purple",
    "text": "Colors now follow the sky at each place's local time: night, dawn, sunrise, midday, golden hour, sunset, dusk. Green is reserved for 'everyone can make it'. Map shows down to the Antarctic edge, northern lands enlarged. Correction: two windows work for all three teams: 10:00–10:30 AM and 8:30–9:00 PM ET (rounds 1–3 said only one)."}
c['notes']['flow4'] = {"x": 2000, "y": -190, "w": 960, "page": "round4", "fill": "yellow",
    "text": "Flow idea: 1) type zones (PST, EST, IST…) — map lights slices, no time needed. 2) App proposes best times (green). 3) Pick one, or optionally type/drag a specific time to see the world at that moment."}
json.dump(c, open(os.path.join(P, 'canvas.json'), 'w'), indent=1)
print([k for k in c['boards'] if c['boards'][k].get('page') == 'round4'])
