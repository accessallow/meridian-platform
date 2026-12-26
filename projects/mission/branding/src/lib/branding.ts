const LOGO = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">',
  '<rect width="64" height="64" rx="12" fill="#14213d"/>',
  '<circle cx="32" cy="32" r="11" fill="#7aa2ff"/>',
  '<ellipse cx="32" cy="32" rx="25" ry="10" transform="rotate(-30 32 32)" fill="none" ',
  'stroke="#fff" stroke-width="3"/><circle cx="53.5" cy="19.5" r="4.5" fill="#ffb454"/></svg>',
].join('');

/** The logo, a planet and an orbit, as an icon of the platform's icon set. */
export const MISSION_LOGO_ICON = {
  paths: [
    'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8',
    'M3.8 16.7a9.5 3.8 -30 1 1 16.4-9.4a9.5 3.8 -30 1 1-16.4 9.4',
  ],
};

/** The logo as a `data:` URI, for the favicon and the splash screen. */
export const MISSION_LOGO_URI = `data:image/svg+xml,${encodeURIComponent(LOGO)}`;

/** Mission Control's branding overlay: its name, version, logo, colours and a few strings. */
export const MISSION_BRANDING = {
  applicationName: 'Meridian Mission Control',
  version: '0.1.0',
  tagline: 'A satellite operations console in the browser',
  favicon: MISSION_LOGO_URI,
  splashImage: MISSION_LOGO_URI,
  tokens: {
    light: { 'color-accent': '#2b56b8', 'color-focus': '#2b56b8', 'color-selected': '#d6e2ff' },
    dark: { 'color-accent': '#7aa2ff', 'color-focus': '#9dbaff', 'color-selected': '#26386b' },
  },
  messages: {
    en: {
      'meridian.shell.builtOn':
        'Built on Meridian Platform. The fleet, its telemetry and its faults are simulated.',
    },
  },
  icons: { 'mission-logo': MISSION_LOGO_ICON },
} as const;
