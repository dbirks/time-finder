import json, os, sys
P = sys.argv[1]
c = json.load(open(os.path.join(P, 'canvas.json')))
if not any(p['id'] == 'round7' for p in c['pages']):
    c['pages'].append({"id": "round7", "name": "Round 7 · Decisions (A/B/C/D) + prototype"})
c['launch'] = {"view": "canvas", "page": "round7"}
pos = [(0, 0), (1520, 0), (0, 680), (1520, 680), (0, 1360), (1520, 1360), (0, 2040)]
titles = ['Q1 · Slice highlight', 'Q2 · Night shading', 'Q3 · Day bar chunks', 'Q4 · “OK” mark', 'Q5 · Adding → timeline', 'Q6 · Sharing', 'Q7 · Selected slice']
for i, (x, y) in enumerate(pos):
    k = f'Q{i + 1}.dc.html'
    if os.path.exists(os.path.join(P, k)):
        c['boards'][k] = {"x": x, "y": y, "w": 1440, "h": 560, "title": titles[i], "page": "round7"}
        if k not in c['order']:
            c['order'].append(k)
c['notes']['ttl7'] = {"x": 0, "y": -300, "text": "Time Finder · Round 7 · pick A, B, C or D", "kind": "title1", "maxW": 2960, "page": "round7"}
c['notes']['brief7'] = {"x": 0, "y": -170, "w": 1400, "page": "round7", "fill": "blue",
    "text": "Each board is one decision; the outlined option is what the working prototype does now. Comment with a letter (e.g. Q1 B) or a mix. Prototype: https://claude.ai/artifact/WdPrLDkA3SScDkQmkFPNvS · Handoff for the coding agent: the 'claude/time-finder-design-handoff.md' doc in this Claude project."}
json.dump(c, open(os.path.join(P, 'canvas.json'), 'w'), indent=1)
print([k for k in c['boards'] if c['boards'][k].get('page') == 'round7'])
