# Product specification

## Purpose

timezone pie (ADR-0023; formerly Time Finder) is a free, open-source visual meeting-time planner. Its primary audience is all distributed teams, including engineering teams. Users should understand at a glance how a meeting affects people in different time zones, and select a suitable time themselves.

## Core flow

1. Open a working example immediately (Pacific, Eastern, India), with an obvious reset/clear action. Do not imply these are the user's actual teams.
2. Add a city or IANA zone, optionally rename it as a team and edit its schedule. Multiple profiles can share a zone. Locations are optional for scheduling.
3. Set reference zone, date, duration, search range, preferred hours and acceptable hours; optionally mark protected periods. Show assumptions and local dates.
4. Explore a selected instant using a radial wedge or equivalent timeline input; click a suggested start to select it. All views and impact cards use the same state.
5. Show ranked candidate windows, local start/end, preferred/stretch/rest/blocked minutes, best-fit and most-disrupted teams (include ties), and why. Distinguish suggested compromises from full overlap. Never mislabel rest as availability or silently override hard constraints.
6. Copy a text summary, export a one-time ICS event, or share an explicit versioned configuration. The user confirms what gets shared.

## MVP / phases

- P0: rings and accessible timeline, editable profiles, date and duration, recommendation ranking and explanations, local persistence, import/export, single-event ICS, independent core, tzdb update process, HTTP MCP, deployable SPA.
- P1: polar, interactive orthographic globe, flat map with synchronized selection and optional daylight layer; custom view icons designed at P0. All five views are target product scope; sequence may change after prototypes.
- P1: recurrence preview, anchor timezone and explicit DST warnings; no cumulative fairness ledger. Export recurring events only after recurrence interoperability passes tests; preview is still valuable without export.
- Deferred: accounts, calendar integrations, server-side saved teams, public holiday automation, exact geographic timezone polygons, WebMCP, stdio, AI, automated fairness rotation, geolocation permissions, native apps.

## Proposed defaults (editable)

Reference zone: browser's IANA zone if present in bundled provider, otherwise UTC. Default date: reference-zone today. Profiles: Mon–Fri 09:00–17:00 preferred, 07:00–21:00 stretch-eligible outside preferred, rest otherwise; rest excluded from recommendation by default, protected always excluded. Duration 15 min; grid 15 min; allow 5, 10, 15, 30 and 60 min search steps; 1–240 min duration. Default weighting equal per profile; optional headcount display and explicit alternative weighting later. Candidate order: most preferred participant-minutes, then lowest maximum stretch, then total stretch, then earliest instant. See scheduler spec for exact definition.

## UX acceptance

- No account, API key or network request required for routine local scheduling after assets loaded.
- Date, zone, working hours, selected instant and duration stay synchronized across views.
- A missing common preferred window is an explicit state, not an error or a forced recommendation.
- A missing acceptable window shows no recommendation, offers editing/search alternatives and optionally asynchronous meetings; no blocked suggestion.
- No unexplained score or moral judgment; use factual terms such as best fit and most outside preferred hours.
- An all-equal fit is reported as a tie. Rest is distinguished from calendar availability; without integrations, the app cannot know actual free/busy status.
- Mobile, keyboard, screen reader and light/dark modes are first-class.

## Non-goals

Not a calendar service, workforce monitoring system, time tracking system, meeting booking service or mandatory fairness policy. No automatic external actions. No guarantee of future government time-zone rules.
