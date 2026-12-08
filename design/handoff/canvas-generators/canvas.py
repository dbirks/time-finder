from gen import *
import json
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T04:20:00Z"}, "title": "Time Finder — UI directions A–D",
          "launch": {"view": "canvas"}, "pages": [],
          "boards": {
              "Main.dc.html": {"x": 0, "y": 0, "w": 1440, "h": 1180, "title": "A · Mochi (warm, tactile, light)", "expand": "fill"},
              "Glass.dc.html": {"x": 1520, "y": 0, "w": 1440, "h": 1040, "title": "B · Smoky glass (night, astronomical)", "expand": "fill"},
              "Daybreak.dc.html": {"x": 0, "y": 1300, "w": 1440, "h": 1200, "title": "C · Daybreak hybrid (mochi forms on frosted sky)", "expand": "fill"},
              "Instrument.dc.html": {"x": 1520, "y": 1300, "w": 1440, "h": 1000, "title": "D · Instrument (timeline-first, print-precise)", "expand": "fill"},
          },
          "order": ["Main.dc.html", "Glass.dc.html", "Daybreak.dc.html", "Instrument.dc.html"],
          "notes": {"ttl": {"x": 0, "y": -300, "text": "Time Finder · Round 1 · four directions", "kind": "title1", "maxW": 2960},
                    "brief": {"x": 0, "y": -170, "w": 900, "text": "Same state on every board: Pacific, Eastern, India · Mon 7 Dec 2026 · 15 min · reference ET. Spec example from SCHEDULER_SPEC. No common preferred time; 10:00–10:30 AM ET is the only window acceptable to all.", "fill": "yellow"}},
          "designSystems": []}
canvas["boards"]={k:v for k,v in canvas["boards"].items() if os.path.exists(os.path.join(OUT,k))}
canvas["order"]=[k for k in canvas["order"] if k in canvas["boards"]]
json.dump(canvas, open(os.path.join(OUT, "canvas.json"), "w"), indent=1)
