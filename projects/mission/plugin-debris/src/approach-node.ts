import { Signal } from '@angular/core';
import { Lookups } from '@meridian/core';
import { Node, property, propertySet } from '@meridian/nodes';
import {
  conditionName,
  formatMissionTime,
  formatValue,
  Satellite,
  SATELLITE_ACTIONS_FOLDER,
} from '@mc/model';
import { Approach, MISS_DISTANCE, riskOf } from './approach';

const ICONS = {
  nominal: 'mc-approach',
  warning: 'mc-approach-warning',
  alarm: 'mc-approach-alarm',
} as const;

/** The time until something, for example `1 h 12 min`. */
export function timeUntil(time: number, now: number): string {
  const seconds = Math.max(0, Math.round((time - now) / 1000));
  const [hours, minutes] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60)];
  if (hours) return `${String(hours)} h ${String(minutes).padStart(2, '0')} min`;
  return minutes ? `${String(minutes)} min` : `${String(seconds)} s`;
}

/** Where the object passes, for example `0.31 km above`. */
export function heightOf(approach: Approach): string {
  const { above } = approach;
  return `${Math.abs(above).toFixed(2)} km ${above < 0 ? 'below' : 'above'}`;
}

/**
 * An approach. Its lookup carries the satellite as well, so selecting an approach moves the
 * mission focus, and every view with it, to that satellite.
 */
export class ApproachNode extends Node {
  constructor(
    readonly approach: Approach,
    now: Signal<number>,
  ) {
    const { satellite, object } = approach;
    const risk = riskOf(approach);
    super({
      name: approach.id,
      displayName: `${satellite.name} · ${object.name}`,
      icon: ICONS[risk],
      lookup: Lookups.keyed([Approach, approach], [Satellite, satellite]),
      actions: [{ folder: SATELLITE_ACTIONS_FOLDER }],
      preferredAction: 'mc.globe.show',
      propertySets: [
        propertySet('approach', 'Close approach', [
          property({ id: 'risk', displayName: 'Risk', value: () => conditionName(risk) }),
          property({
            id: 'time',
            displayName: 'Closest at',
            value: () => formatMissionTime(approach.time).slice(11),
          }),
          property({ id: 'in', displayName: 'In', value: () => timeUntil(approach.time, now()) }),
          property({
            id: 'distance',
            displayName: 'Distance',
            value: () => formatValue(MISS_DISTANCE, approach.distance),
          }),
          property({
            id: 'height',
            displayName: 'Height',
            description: 'How far above or below the satellite the object passes.',
            value: () => heightOf(approach),
          }),
          property({
            id: 'speed',
            displayName: 'Relative speed',
            value: () => `${approach.speed.toFixed(1)} km/s`,
          }),
          property({ id: 'kind', displayName: 'Object', value: () => object.kind }),
        ]),
      ],
    });
  }
}
