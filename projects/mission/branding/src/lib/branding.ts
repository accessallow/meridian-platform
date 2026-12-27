/**
 * The colours of the logo. An SVG image follows the colour scheme of the page that shows it, so one
 * image serves both themes of the application, whatever the operating system prefers.
 */
const LOGO_STYLE = [
  '<style>.i{stroke:#14213d}.q{stroke:#9aa6bd}.a{stroke:#2b56b8}.b{fill:#14213d}.p{fill:#2b56b8}',
  '@media (prefers-color-scheme:dark){.i{stroke:#eef2fa}.q{stroke:#4d5c7d}.a{stroke:#7aa2ff}',
  '.b{fill:#eef2fa}.p{fill:#7aa2ff}}</style>',
].join('');

/** The satellite at the top of the orbit, and the same one a third and two thirds of the way on. */
const fleet = (satellite: string) =>
  `<g id="s">${satellite}</g><use href="#s" transform="rotate(120 48 48)"/>` +
  '<use href="#s" transform="rotate(240 48 48)"/>';

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">${LOGO_STYLE}${body}</svg>`;

/** The cells of the solar panels: three by two on each side. */
const CELLS = [-23.2, -18, -12.8, 8.2, 13.4, 18.6]
  .flatMap((x) => [-4.5, 0.5].map((y) => `M${String(x)} ${String(y)}h4.6v4h-4.6z`))
  .join('');

/** The logo: a fleet of three on one orbit, around a globe with one meridian marked. */
const LOGO = svg(
  [
    '<circle cx="48" cy="48" r="38" pathLength="360" stroke-dasharray="71 49" ',
    'transform="rotate(-65.5 48 48)" class="i" stroke-width="1.3"/>',
    '<g transform="rotate(23.4 48 48)"><g class="q" stroke-width=".9">',
    '<ellipse cx="48" cy="48" rx="9.3" ry="22"/><ellipse cx="48" cy="48" rx="18" ry="22"/>',
    '<path d="M32.4 32.4h31.2M26 48h44M32.4 63.6h31.2"/></g>',
    '<path d="M48 26A9.3 22 0 0 1 48 70" class="a" stroke-width="3"/>',
    '<circle cx="48" cy="48" r="22" class="i" stroke-width="1.9"/></g>',
    fleet(
      '<g transform="translate(48 10) scale(.66)"><path d="M-9 0H9" class="i" stroke-width="1.8"/>' +
        `<path d="${CELLS}" class="p"/><path d="M-4.6-6.5h9.2V5h-9.2zM-4.4 9.6a5.4 5.4 0 0 1 8.8 0z" class="b"/></g>`,
    ),
  ].join(''),
);

/** The logo for small sizes: without the grid, and with satellites that can still be seen. */
const SMALL_LOGO = svg(
  '<circle cx="48" cy="50" r="17" class="b"/>' +
    '<circle cx="48" cy="50" r="36" pathLength="360" stroke-dasharray="54 66" ' +
    'transform="rotate(-57 48 50)" class="i" stroke-width="5"/>' +
    '<g transform="translate(0 2)">' +
    fleet(
      '<path d="M28 6h13v12H28zM55 6h13v12H55z" class="p"/><path d="M42.5 3h11v18h-11z" class="b"/>',
    ) +
    '</g>',
);

/** The logo as an icon of the platform's icon set. */
export const MISSION_LOGO_ICON = {
  paths: [
    'M12 9.1a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7',
    'M12 2.2a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8M19.8 15.7a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8M4.2 15.7a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8',
    'M15.7 4.4a9 9 0 0 1 5.2 8.2M16.6 20.3a9 9 0 0 1-9.2 0M3.1 12.6a9 9 0 0 1 5.2-8.2',
  ],
};

const uri = (image: string) => `data:image/svg+xml,${encodeURIComponent(image)}`;

/** The logo as a `data:` URI, for the splash screen. */
export const MISSION_LOGO_URI = uri(LOGO);

/** The logo for small sizes as a `data:` URI, for the page's icon and the website. */
export const MISSION_SMALL_LOGO_URI = uri(SMALL_LOGO);

/** Mission Control's branding overlay: its name, version, logo, colours and a few strings. */
export const MISSION_BRANDING = {
  applicationName: 'Meridian Mission Control',
  version: '0.1.0',
  tagline: 'A satellite operations console in the browser',
  favicon: MISSION_SMALL_LOGO_URI,
  splashImage: MISSION_LOGO_URI,
  wordmark: { title: 'Meridian', subtitle: 'Mission Control' },
  // Mission Control's own colours: `flow` for what goes along the lines of the Flow view and the
  // contacts on the globe, `map` for the Earth. The night is multiplied with what it covers.
  tokens: {
    light: {
      'color-accent': '#2b56b8',
      'color-focus': '#2b56b8',
      'color-selected': '#d6e2ff',
      'color-flow-command': '#2b56b8',
      'color-flow-telemetry': '#00706a',
      'color-flow-power': '#8f5600',
      'color-flow-heat': '#b93a0c',
      'color-flow-operator': '#7a3cb0',
      'color-flow-done': '#1c7438',
      'color-flow-radio': '#0b6a9f',
      'color-map-ocean': '#dbe5f7',
      'color-map-land': '#ffffff',
      'color-map-coast': '#a3b3d6',
      'color-map-grid': '#c8d5ec',
      'color-map-night': '#c9d2e3',
      'color-map-air': '#7f9fe6',
    },
    dark: {
      'color-accent': '#7aa2ff',
      'color-focus': '#9dbaff',
      'color-selected': '#26386b',
      'color-flow-command': '#7aa2ff',
      'color-flow-telemetry': '#4fd1c5',
      'color-flow-power': '#ffb454',
      'color-flow-heat': '#ff8a5c',
      'color-flow-operator': '#c9a0ff',
      'color-flow-done': '#6fd08c',
      'color-flow-radio': '#5cc0f5',
      'color-map-ocean': '#24304d',
      'color-map-land': '#46557a',
      'color-map-coast': '#6b7fb0',
      'color-map-grid': '#303c5e',
      'color-map-night': '#808894',
      'color-map-air': '#6f97ff',
    },
  },
  messages: {
    en: {
      'meridian.shell.builtOn':
        'Built on Meridian Platform. The fleet, its telemetry and its faults are simulated.',
    },
  },
  icons: { 'mission-logo': MISSION_LOGO_ICON },
} as const;
