const LOGO = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">',
  '<rect width="64" height="64" rx="12" fill="#0b6b73"/>',
  '<path d="M14 46V18l18 16 18-16v28" fill="none" stroke="#fff" stroke-width="6" ',
  'stroke-linecap="round" stroke-linejoin="round"/></svg>',
].join('');

/** The logo as an icon of the platform's icon set. */
export const CRM_LOGO_ICON = {
  paths: ['M4 4h16v16H4z', 'M7 16V8l5 5 5-5v8'],
};

/** The logo as a `data:` URI, for the favicon and the splash screen. */
export const LOGO_URI = `data:image/svg+xml,${encodeURIComponent(LOGO)}`;

/**
 * CRM Studio's branding overlay: its name, version, logo and colours, plus overrides of a few
 * platform strings. The platform's code and message bundles are never forked.
 */
export const CRM_BRANDING = {
  applicationName: 'Meridian CRM Studio',
  version: '0.1.0',
  tagline: 'Customers, orders and products in one workbench',
  favicon: LOGO_URI,
  splashImage: LOGO_URI,
  tokens: {
    light: { 'color-accent': '#0b6b73', 'color-focus': '#0b6b73', 'color-selected': '#cdeef0' },
    dark: { 'color-accent': '#4fc3c9', 'color-focus': '#6fd3db', 'color-selected': '#1d4a4d' },
  },
  messages: {
    en: {
      'meridian.notifications.none': 'You are all caught up.',
      'meridian.shell.builtOn':
        'Built on Meridian Platform, a NetBeans-style framework for Angular.',
    },
  },
  icons: { 'crm-logo': CRM_LOGO_ICON },
} as const;
