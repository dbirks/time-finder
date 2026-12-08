export const viewIcons = {
  rings:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M 20.69 14.33 A 9 9 0 1 1 8.92 3.54" /><path d="M 16.83 13.29 A 5 5 0 1 1 10.29 7.3" /><path d="M 12.45 6.82 L 12.83 2.54 A 9.5 9.5 0 0 1 21.36 10.35 L 17.12 11.1 A 5.2 5.2 0 0 0 12.45 6.82 Z" /><circle cx="17.1" cy="6.5" r="1.1" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" /></svg>',
  polar:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><path d="M 12 3 V 21" /><path d="M 4.21 16.5 L 19.79 7.5" /><path d="M 4.21 7.5 L 19.79 16.5" /><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" /></svg>',
  globe:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4.2" ry="9" /><ellipse cx="12" cy="12" rx="9" ry="3.4" /></svg>',
  map: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="16" rx="3" /><path d="M 7.5 7 H 16.5 C 19 9.7 19 14.3 16.5 17 H 7.5 C 5 14.3 5 9.7 7.5 7 Z" /><path d="M 5.6 12 H 18.4" /><circle cx="14.5" cy="9.6" r="1.25" fill="currentColor" stroke="none" /></svg>',
  timeline:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M 3 6.5 H 16" /><path d="M 7 12 H 21" /><path d="M 3.5 17.5 H 12.5" /><path d="M 14 3 V 21" /><circle cx="14" cy="3" r="1.25" fill="currentColor" stroke="none" /></svg>',
} as const;

export type ViewIconName = keyof typeof viewIcons;
