import json, os, sys
P = sys.argv[1]
c = json.load(open(os.path.join(P, 'canvas.json')))
c['pages'] = [{"id": "round1", "name": "Round 1 · Four directions"}, {"id": "round2", "name": "Round 2 · Polar map, blue mochi"}]
for k in ("Main.dc.html", "Glass.dc.html", "Daybreak.dc.html", "Instrument.dc.html"):
    if k in c['boards']:
        c['boards'][k].setdefault('page', 'round1')
for n in c['notes'].values():
    n.setdefault('page', 'round1')
c['launch'] = {"view": "canvas", "page": "round2"}
NEW = {
    "PolarLift.dc.html": {"x": 0, "y": 0, "w": 1440, "h": 1120, "title": "E · Polar mochi, lifted slice", "expand": "fill", "page": "round2"},
    "PolarClock.dc.html": {"x": 1520, "y": 0, "w": 1440, "h": 1120, "title": "F · Clock bezel, morning to night rim", "expand": "fill", "page": "round2"},
    "PolarPie.dc.html": {"x": 0, "y": 1240, "w": 1440, "h": 1120, "title": "G · Popped pie, teams pulled out", "expand": "fill", "page": "round2"},
    "PolarStencil.dc.html": {"x": 1520, "y": 1240, "w": 1440, "h": 1120, "title": "H · Stencil blueprint, hatched night", "expand": "fill", "page": "round2"},
}
H = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
for k, v in NEW.items():
    if os.path.exists(os.path.join(P, k)):
        v = dict(v, **H.get(k, {}))
        c['boards'][k] = v
        if k not in c['order']:
            c['order'].append(k)
c['pages'].append({"id": "round3", "name": "Round 3 · Chunky, zone codes, day bar"}) if not any(p['id']=='round3' for p in c['pages']) else None
c['launch'] = {"view": "canvas", "page": "round3"}
for k, v in {
    "ChunkyDay.dc.html": {"x": 0, "y": 0, "w": 1440, "h": 1380, "title": "I · Chunky day (light)", "expand": "fill", "page": "round3"},
    "MoodyNight.dc.html": {"x": 1520, "y": 0, "w": 1440, "h": 1380, "title": "J · Moody night (dark, whole slices tinted)", "expand": "fill", "page": "round3"},
    "DayBarFirst.dc.html": {"x": 0, "y": 1500, "w": 1440, "h": 1380, "title": "K · Day bar first, map beside it", "expand": "fill", "page": "round3"},
    "CandyDial.dc.html": {"x": 1520, "y": 1500, "w": 1440, "h": 1380, "title": "L · Candy dial (drag the sun)", "expand": "fill", "page": "round3"},
}.items():
    if os.path.exists(os.path.join(P, k)):
        c['boards'][k] = dict(v, **H.get(k, {}))
        if k not in c['order']:
            c['order'].append(k)
c['notes']['ttl3'] = {"x": 0, "y": -300, "text": "Time Finder · Round 3 · chunky, zone codes, day bar", "kind": "title1", "maxW": 2960, "page": "round3"}
c['notes']['brief3'] = {"x": 0, "y": -170, "w": 1100, "page": "round3", "fill": "orange",
                        "text": "Orange mornings (7–9), teal work (9–5), purple evenings (5–9), navy night. Continents simplified and smoothed; only the big team countries (US, India) are dashed in. Typing PST, EST, IST lights up whole slices, not countries. Map now stops at 35°S so the north reads bigger."}
c['notes']['ttl2'] = {"x": 0, "y": -300, "text": "Time Finder · Round 2 · polar map, blue mochi", "kind": "title1", "maxW": 2960, "page": "round2"}
c['notes']['brief2'] = {"x": 0, "y": -170, "w": 1000, "page": "round2", "fill": "blue",
                        "text": "Top-down from the North Pole, 3:00 PM UTC Mon 7 Dec (10:00 AM ET). Real Natural Earth outlines, real sun position: night, twilight steps and the sunrise and sunset lines are computed for that instant. Pie slices are nominal one-hour zones (India's is half an hour off), not legal borders."}
json.dump(c, open(os.path.join(P, 'canvas.json'), 'w'), indent=1)
print([k for k in c['order']])
