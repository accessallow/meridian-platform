import { EquipmentId } from './plant';
import { StepKind } from './procedure';

/** The icons of the Flow view, as SVG path data in a field of 24 by 24. */
export const PART_ICONS: Readonly<Record<EquipmentId | 'operator' | 'station', string>> = {
  operator: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4.5 20.5c0-4.5 3.5-6 7.5-6s7.5 1.5 7.5 6',
  station:
    'M4 7a13 13 0 0 0 13 13zM10.5 13.5L15 9M8 18l-1.5 3h7M15 5a4 4 0 0 1 4 4M15 1.5a7.5 7.5 0 0 1 7.5 7.5',
  radio:
    'M12 11v10M8.5 21h7M12 7a2 2 0 1 0 0 4a2 2 0 1 0 0-4M7.5 13.5a6.5 6.5 0 0 1 0-9M16.5 13.5a6.5 6.5 0 0 0 0-9M4.5 16a10.5 10.5 0 0 1 0-14M19.5 16a10.5 10.5 0 0 0 0-14',
  array:
    'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  battery:
    'M4.5 7.5h12a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-12a1.5 1.5 0 0 1-1.5-1.5v-6a1.5 1.5 0 0 1 1.5-1.5zM21 10.5v3M6.5 10.5v3M10 10.5v3',
  bus: 'M13.5 3L5 13.5h6L10 21l8.5-10.5h-6z',
  computer:
    'M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM9.5 9.5h5v5h-5zM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3',
  heater:
    'M12.5 3c.5 4 5.5 6 5.5 11.5a6 6 0 0 1-12 0c0-2.5 1.3-4 2.3-5.5c.5 1.5 1.2 2 2 2.5c-.3-3 .2-6 2.2-8.5z',
  payload:
    'M4 8h3.5l1.5-2.5h6L16.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7',
  attitude: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M15.7 8.3l-2.2 5.2-5.2 2.2 2.2-5.2z',
};

export const STEP_ICONS: Readonly<Record<StepKind | 'done' | 'failed', string>> = {
  note: 'M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v4h4M9 12h6M9 16h4',
  check: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5L20 20',
  wait: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3.5 2',
  confirm:
    'M9 4.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7M2.5 20c0-4 2.8-5.5 6.5-5.5s6.5 1.5 6.5 5.5M15.5 10.5l2 2 4-4',
  send: 'M21 3L3 10l7 4 4 7zM21 3L10 14',
  verify: 'M12 3l7 2.5v6c0 5-3.5 8-7 9.5c-3.5-1.5-7-4.5-7-9.5v-6zM8.8 11.8l2.3 2.3 4.2-4.2',
  done: 'M5 12.5l4.5 4.5L19 7.5',
  failed: 'M7 7l10 10M17 7L7 17',
};

/** A satellite, in a field of 32 by 32. */
export const SATELLITE_ICON =
  'M14 11h4a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM9 16h3M20 16h3M16 21v2.5M12.5 27a4.5 4.5 0 0 1 7 0M0 11.5h9v9H0zM23 11.5h9v9h-9zM4.5 11.5v9M27.5 11.5v9M0 16h9M23 16h9';
