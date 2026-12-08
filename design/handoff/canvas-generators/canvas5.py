import json, os, sys
P = sys.argv[1]
H = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
c = json.load(open(os.path.join(P, 'canvas.json')))
if not any(p['id'] == 'round5' for p in c['pages']):
    c['pages'].append({"id": "round5", "name": "Round 5 · Flow: add zones → line up → pick"})
c['launch'] = {"view": "canvas", "page": "round5"}
NEW = {
    "Start.dc.html": {"x": 0, "y": 0, "w": 1440, "h": 1460, "title": "S1 · Start: click slices or search (one zone so far)"},
    "TimelineFocus.dc.html": {"x": 1520, "y": 0, "w": 1440, "h": 1460, "title": "S2 · Zones added: timeline grows, map shrinks"},
    "MapFocus.dc.html": {"x": 0, "y": 1580, "w": 1440, "h": 1460, "title": "S3 · Swap: map big, timeline docked at the bottom"},
    "SearchSheet.dc.html": {"x": 1520, "y": 1580, "w": 1440, "h": 1100, "title": "S4 · Search: codes, cities, countries"},
    "PhoneFlow.dc.html": {"x": 0, "y": 3160, "w": 1440, "h": 1000, "title": "S5 · Phone flow, three steps"},
}
for k, v in NEW.items():
    if os.path.exists(os.path.join(P, k)):
        v = dict(v, page="round5", **H.get(k, {}))
        if k not in ("PhoneFlow.dc.html",):
            v["expand"] = "fill"
        c['boards'][k] = v
        if k not in c['order']:
            c['order'].append(k)
c['notes']['ttl5'] = {"x": 0, "y": -300, "text": "Time Finder · Round 5 · add zones → line up → pick", "kind": "title1", "maxW": 2960, "page": "round5"}
c['notes']['brief5'] = {"x": 0, "y": -170, "w": 1400, "page": "round5", "fill": "purple",
    "text": "Fixes: no green in the sky (dawn → gold → haze → blue → haze → golden hour → sunset → dusk). Morning/evening marked with 7 AM and 7 PM pills; noon and midnight are labels, no moon icon. Success is no longer green: thumbs up (best), sideways (OK), down (someone asleep), shown as brackets over the bars. Handles have three grip lines. Views cut to Map + Timeline."}
json.dump(c, open(os.path.join(P, 'canvas.json'), 'w'), indent=1)
print([k for k in c['boards'] if c['boards'][k].get('page') == 'round5'])
