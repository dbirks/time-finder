/**
 * Time Finder handoff icons (round 10), inlined as SVG strings. Source:
 * design/handoff/icons/*.svg. Stroke icons keep `currentColor` (except `logoA`,
 * which keeps its own palette) and all are marked `aria-hidden="true"` /
 * `focusable="false"` so they are decorative.
 * Round 9: `okTilde` replaces the old shrug figure as the OK mark
 * (ADR-0012); `shareLink` is the header Share icon (ADR-0011).
 * Round 10: `logoA`, `back`, `calendar`, `copy`, `download`.
 */
export const icons = {
  back: '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  bestThumb:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M7 11v9H4v-9h3zM7 11l4-7a2 2 0 0 1 2.6 2.4L12.8 10H18a2 2 0 0 1 2 2.4l-1.3 6A2.5 2.5 0 0 1 16.3 20H7"/></svg>',
  biggerMap:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  biggerTimeline:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  calendar:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg>',
  city: '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.3"/></svg>',
  copy: '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  country:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
  download:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/></svg>',
  logoA:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.5" fill="#30477F"/><path d="M16 16 L16 1.5 A14.5 14.5 0 0 1 28.56 8.75Z" fill="#F4A462"/><path d="M16 16 L28.56 8.75 A14.5 14.5 0 0 1 28.56 23.25Z" fill="#A9D3F2"/><path d="M16 16 L3.44 23.25 A14.5 14.5 0 0 1 3.44 8.75Z" fill="#6A4598"/><circle cx="16" cy="16" r="14.5" fill="none" stroke="#EAF1FF" stroke-width="2"/><circle cx="16" cy="16" r="3" fill="#0D1530" stroke="#EAF1FF" stroke-width="1.6"/></svg>',
  okTilde:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14.5C5.5 9.5 8.5 9 12 12s6.5 2.5 9-2.5"/></svg>',
  shareLink:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>',
  search:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  settings:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
  sunrise:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 18.5h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4.5 18.5a5.5 5.5 0 0 1 11 0z" fill="currentColor"/><path d="M20.5 3.5v7M17.8 6.2l2.7-2.7 2.7 2.7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  sunset:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 18.5h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4.5 18.5a5.5 5.5 0 0 1 11 0z" fill="currentColor"/><path d="M20.5 3.5v7M17.8 7.8l2.7 2.7 2.7-2.7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  themeDark:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  themeLight:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  viewMap:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 12V2.8M12 12l7.9 4.6M12 12l-7.9 4.6"/><path d="M6.6 9.4c1.2-1.8 3.4-2.2 4.4-1 .8 1-.2 2-1.4 2.2-1.3.2-1.2 1.6-2.4 1.6-.9 0-1.3-1.6-.6-2.8z" fill="currentColor" stroke="none"/><path d="M14.6 13.6c1.4-.6 3 .1 3.2 1.3.2 1.1-1.2 1.5-2.3 1.2-1-.3-2-1.6-.9-2.5z" fill="currentColor" stroke="none"/></svg>',
  viewTimeline:
    '<svg focusable="false" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h9M7 12h13M3 17h8M15 3.5v17"/></svg>',
} as const;

export type IconName = keyof typeof icons;

/** Returns an icon with its width/height set to `size` (default 24). */
export function iconSvg(name: IconName, size = 24): string {
  return icons[name]
    .replace(/\swidth="\d+"/, ` width="${size}"`)
    .replace(/\sheight="\d+"/, ` height="${size}"`);
}
