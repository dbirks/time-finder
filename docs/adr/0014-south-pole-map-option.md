# 0014. A Settings option centres the map on the South Pole

- Status: Accepted
- Date: 2026-12-09

## Context

The polar map is drawn as seen from above the North Pole: the north pole is
the centre of the disc, the disc is clipped at about 62°S, and the far south
is a thin rim. For a maintainer planning meetings
across the southern hemisphere (Sydney, Auckland, Santiago), the interesting
land sits compressed at the rim while Antarctica is not drawn at all. The
request: a Settings option that centres the same map on the South Pole instead.

## Decision

1. **A stored map setting, not a URL parameter.** `time-finder-map-settings`
   gains `pole: 'north' | 'south'`, default `'north'`. Values stored before
   this ADR have no `pole` and read as north. Share links do not carry the
   setting (ADR-0011 is unchanged): the receiver sees their own choice.
   Settings grows a "Map centre" radio group with the same style as the
   existing controls, keyboard and touch operable.
2. **The south view is the mirror of the north view.** Seen from above the
   South Pole, latitude −90 is the centre, the equator keeps the same radius,
   and the far north runs to the rim at the mirrored clip limit (62°N). East
   runs the other way round the disc: the projection is
   `r = R·((90+lat)/CLIP)^0.74`, angle `90° + lon` (north: angle `90° − lon`).
   The now/noon orientation convention is unchanged — a slice still sits at
   its UTC offset's longitude, so slices, sky colours, codes, chips, badges,
   hover/tap highlights, the sky ring and its labels all line up with the land
   and with each other in both views.
3. **Land is baked, not mirrored at runtime.** The south view needs land the
   north projection clips away (Antarctica), so it cannot be derived from
   `land-polar.json` by mirroring. `design/handoff/map/build-polar-land-south.cjs`
   bakes `land-polar-south.json` from the same Natural Earth source with the
   same simplification and smoothing, verified against the recorded formula
   at build time. See `docs/data-update.md` §3.
4. **Night bands are computed for the south view.** The twilight/night bands
   bisect solar elevation from the centred pole toward the rim (−89.9°S to
   62°N in the south view) and use the mirrored sector geometry.
5. **The map says which pole it shows.** In the south view the map's
   accessible name says "Map seen from above the South Pole".

## Consequences

- One more generated file (`land-polar-south.json`, ~44 KB) to regenerate on
  a Natural Earth refresh; both files come from the same cached source.
- Every geometry helper in `apps/web/src/components/map/geometry.ts` takes an
  optional `south` flag; the north view stays the default everywhere, so
  existing call sites and tests are unchanged.
- The static ring/gutter/tint geometry is now built per pole on first use
  (memoized) instead of at module load.