import json, os, sys
P = sys.argv[1]
H = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
c = json.load(open(os.path.join(P, 'canvas.json')))
if not any(p['id'] == 'round6' for p in c['pages']):
    c['pages'].append({"id": "round6", "name": "Round 6 · Landing → lined up, no tabs"})
c['launch'] = {"view": "canvas", "page": "round6"}
NEW = {
    "Landing.dc.html": {"x": 0, "y": 0, "w": 1440, "h": 1500, "title": "T1 · Landing: add zones, click slices (no tabs)", "expand": "fill"},
    "LinedUp.dc.html": {"x": 1520, "y": 0, "w": 1440, "h": 1300, "title": "T2 · After Enter: timeline takes over, 6 zones (dark)", "expand": "fill"},
    "LinedUpLight.dc.html": {"x": 3040, "y": 0, "w": 1440, "h": 1300, "title": "T2L · Same, light", "expand": "fill"},
    "MapColors.dc.html": {"x": 0, "y": 1620, "w": 1440, "h": 980, "title": "T3 · Land and ocean color options"},
    "Details.dc.html": {"x": 1520, "y": 1620, "w": 1440, "h": 980, "title": "T4 · Details: slice states, icons, ratings, search order"},
    "PhoneV2.dc.html": {"x": 3040, "y": 1620, "w": 1440, "h": 1000, "title": "T5 · Phone: hour chunks, scrolling zones, share"},
}
for k, v in NEW.items():
    if os.path.exists(os.path.join(P, k)):
        c['boards'][k] = dict(v, page="round6", **H.get(k, {}))
        if k not in c['order']:
            c['order'].append(k)
c['notes']['ttl6'] = {"x": 0, "y": -300, "text": "Time Finder · Round 6 · landing → lined up, no tabs", "kind": "title1", "maxW": 4480, "page": "round6"}
c['notes']['brief6'] = {"x": 0, "y": -170, "w": 1500, "page": "round6", "fill": "blue",
    "text": "No Map/Timeline tabs: the screen changes by itself. Landing = big map + search. Press Enter on a zone and the timeline takes the top; the map tucks into the side with a 'Bigger map' button. Continents now dark like the background, ocean carries the sky colors. Hovered slice = bolder, rounded version of its own color. No sideways thumb, no thumbs-down line, no drag handle on the map."}
json.dump(c, open(os.path.join(P, 'canvas.json'), 'w'), indent=1)
print([k for k in c['boards'] if c['boards'][k].get('page') == 'round6'])
