import { LayerEntry } from '@meridian/core';
import { IconDefinition } from './icon-service';

/**
 * The built-in icon set: 24×24 stroke icons drawn for Meridian. Each is an entry of the `Icons`
 * registry folder, so modules and branding can add icons or replace these by id.
 */
export const BUILTIN_ICONS: Readonly<Record<string, IconDefinition>> = {
  bell: { paths: ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21a2 2 0 0 0 4 0'] },
  check: { paths: ['M5 12l5 5L20 7'] },
  'arrow-down': { paths: ['M12 5v14', 'M6 13l6 6 6-6'] },
  'arrow-up': { paths: ['M12 19V5', 'M6 11l6-6 6 6'] },
  'chevron-down': { paths: ['M6 9l6 6 6-6'] },
  'chevron-left': { paths: ['M15 6l-6 6 6 6'] },
  'chevron-right': { paths: ['M9 6l6 6-6 6'] },
  'chevron-up': { paths: ['M6 15l6-6 6 6'] },
  close: { paths: ['M6 6l12 12', 'M18 6L6 18'] },
  copy: { paths: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'] },
  cut: {
    paths: [
      'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      'M18 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      'M8.1 16.1L19 3',
      'M15.9 16.1L5 3',
    ],
  },
  delete: { paths: ['M3 6h18', 'M8 6V4h8v2', 'M6 6l1 14h10l1-14', 'M10 11v6', 'M14 11v6'] },
  error: { paths: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M15 9l-6 6', 'M9 9l6 6'] },
  exit: { paths: ['M9 21H5V3h4', 'M16 17l5-5-5-5', 'M21 12H9'] },
  file: { paths: ['M6 3h8l5 5v13H6z', 'M14 3v5h5'] },
  folder: { paths: ['M3 6h6l2 2h10v11H3z'] },
  info: { paths: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 11v5', 'M12 8h.01'] },
  maximize: { paths: ['M4 4h16v16H4z', 'M4 8h16'] },
  minimize: { paths: ['M5 19h14'] },
  move: {
    paths: [
      'M12 3v18',
      'M3 12h18',
      'M9 6l3-3 3 3',
      'M9 18l3 3 3-3',
      'M6 9l-3 3 3 3',
      'M18 9l3 3-3 3',
    ],
  },
  navigator: { paths: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M15.5 8.5l-2 5-5 2 2-5z'] },
  keyboard: { paths: ['M3 6h18v12H3z', 'M7 10h1', 'M11 10h2', 'M16 10h1', 'M7 14h10'] },
  paste: { paths: ['M9 3h6v3H9z', 'M9 5H6v16h12V5h-3'] },
  plus: { paths: ['M12 5v14', 'M5 12h14'] },
  properties: { paths: ['M4 6h16', 'M4 12h16', 'M4 18h16', 'M8 4v4', 'M16 10v4', 'M10 16v4'] },
  redo: { paths: ['M15 14l5-5-5-5', 'M20 9H10a6 6 0 0 0 0 12h3'] },
  refresh: { paths: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'] },
  restore: { paths: ['M8 8h12v12H8z', 'M4 16V4h12'] },
  rename: { paths: ['M4 20h4L19 9l-4-4L4 16z', 'M13 7l4 4'] },
  save: { paths: ['M5 3h11l3 3v15H5z', 'M8 3v5h7V3', 'M8 21v-7h8v7'] },
  'save-all': { paths: ['M8 7h9l3 3v11H8z', 'M11 7v4h5V7', 'M5 17V4h9'] },
  search: { paths: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M21 21l-5-5'] },
  'select-all': { paths: ['M4 4h16v16H4z', 'M8 12l3 3 5-6'] },
  clear: { paths: ['M7 21h10', 'M5 15l9-9 5 5-6 6H8z', 'M9 11l5 5'] },
  question: {
    paths: [
      'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
      'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6',
      'M12 17h.01',
    ],
  },
  stop: { paths: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9 9h6v6H9z'] },
  success: { paths: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M8 12l3 3 5-6'] },
  tasks: { paths: ['M4 6h2', 'M9 6h11', 'M4 12h2', 'M9 12h11', 'M4 18h2', 'M9 18h11'] },
  terminal: { paths: ['M3 4h18v16H3z', 'M7 9l3 3-3 3', 'M12 15h5'] },
  wrap: { paths: ['M4 6h16', 'M4 12h13a3 3 0 0 1 0 6h-4', 'M15 16l-2 2 2 2', 'M4 18h5'] },
  undo: { paths: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'] },
  users: {
    paths: [
      'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
      'M2 21v-1a6 6 0 0 1 12 0v1',
      'M16 3.5a4 4 0 0 1 0 7',
      'M22 21v-1a6 6 0 0 0-4-5.6',
    ],
  },
  warning: { paths: ['M12 3L2 21h20z', 'M12 10v4', 'M12 17h.01'] },
};

/** The built-in icons as `Icons` registry entries. */
export const BUILTIN_ICON_ENTRIES: readonly LayerEntry[] = Object.entries(BUILTIN_ICONS).map(
  ([id, icon]) => ({ id, attrs: { ...icon } }),
);
