import { Branding } from '@meridian/shell';

/** Lighthouse's name, colours and words, on top of the platform's. */
export const LIGHTHOUSE: Branding = {
  applicationName: 'Lighthouse Help Desk',
  version: '1.0.0',
  tagline: 'Every ticket, one beam of light',
  tokens: {
    light: { 'color-accent': '#9a3412', 'color-focus': '#9a3412', 'color-selected': '#ffe4d1' },
    dark: { 'color-accent': '#fb923c', 'color-focus': '#fdba74', 'color-selected': '#4a2414' },
  },
  messages: { en: { 'meridian.notifications.none': 'All quiet on the help desk.' } },
};
