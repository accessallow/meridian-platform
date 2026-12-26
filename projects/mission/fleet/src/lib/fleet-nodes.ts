import { computed } from '@angular/core';
import { Lookups } from '@meridian/core';
import { Children, Node, property, propertySet } from '@meridian/nodes';
import {
  AlarmLog,
  Condition,
  conditionName,
  conditionOf,
  Fleet,
  formatDegrees,
  formatValue,
  GroundStation,
  MissionClock,
  Satellite,
  SATELLITE_ACTIONS_FOLDER,
  TELEMETRY_ACTIONS_FOLDER,
  TelemetryChannel,
  TelemetryPoint,
  TelemetrySource,
} from '@mc/model';
import { orbitOf } from '@mc/orbit';

/** The id of the action that shows a satellite on the globe (`mc.globe`). */
export const SHOW_ON_GLOBE_ACTION = 'mc.globe.show';
/** The id of the action that opens a chart (`mc.telemetry`). */
export const OPEN_CHART_ACTION = 'mc.telemetry.openChart';

/** What the nodes show besides the satellites themselves. */
export interface FleetSources {
  readonly clock: MissionClock;
  readonly telemetry: TelemetrySource | null;
  readonly alarms: AlarmLog | null;
}

/** The icon of a satellite in `condition`. */
export function satelliteIcon(condition: Condition): string {
  return condition === 'nominal' ? 'mc-satellite' : `mc-satellite-${condition}`;
}

/** A satellite. Its position properties follow the mission clock while something shows them. */
export class SatelliteNode extends Node {
  constructor(
    readonly satellite: Satellite,
    { clock, telemetry, alarms }: FleetSources,
  ) {
    const orbit = orbitOf(satellite);
    const { elements } = satellite;
    // One update a second is plenty for figures that people read.
    const second = computed(() => Math.floor(clock.time() / 1000) * 1000);
    const state = computed(() => orbit.stateAt(second()));
    const show = (value: string | undefined) => value ?? 'Unknown';
    super({
      name: satellite.id,
      displayName: satellite.name,
      shortDescription: satellite.payload,
      icon: 'mc-satellite',
      children: telemetry ? subsystemsOf(satellite, telemetry) : Children.LEAF,
      lookup: Lookups.keyed([Satellite, satellite]),
      actions: [{ folder: SATELLITE_ACTIONS_FOLDER }],
      preferredAction: SHOW_ON_GLOBE_ACTION,
      propertySets: [
        propertySet('position', 'Position', [
          property({
            id: 'latitude',
            displayName: 'Latitude',
            value: () => {
              const s = state();
              return show(s ? formatDegrees(s.latitude, 'latitude') : undefined);
            },
          }),
          property({
            id: 'longitude',
            displayName: 'Longitude',
            value: () => {
              const s = state();
              return show(s ? formatDegrees(s.longitude, 'longitude') : undefined);
            },
          }),
          property({
            id: 'altitude',
            displayName: 'Altitude',
            value: () => {
              const s = state();
              return show(s ? `${s.altitude.toFixed(0)} km` : undefined);
            },
          }),
          property({
            id: 'speed',
            displayName: 'Speed',
            value: () => {
              const s = state();
              return show(s ? `${s.speed.toFixed(2)} km/s` : undefined);
            },
          }),
          property({
            id: 'light',
            displayName: 'Light',
            description: 'Whether the Sun reaches the satellite or the Earth is in the way.',
            value: () => {
              const s = state();
              return show(s ? (s.sunlit ? 'Sunlight' : 'Eclipse') : undefined);
            },
          }),
        ]),
        propertySet('satellite', 'Satellite', [
          property({
            id: 'status',
            displayName: 'Status',
            description: 'The worst of its alarms that are not over.',
            value: () => conditionName(alarms?.condition(satellite.id) ?? 'nominal'),
          }),
          property({ id: 'payload', displayName: 'Payload', value: () => satellite.payload }),
          property({ id: 'launched', displayName: 'Launched', value: () => satellite.launched }),
          property({
            id: 'mass',
            displayName: 'Mass',
            value: () => `${satellite.mass.toLocaleString('en')} kg`,
          }),
        ]),
        propertySet('orbit', 'Orbit', [
          property({
            id: 'period',
            displayName: 'Period',
            value: () => `${orbit.period.toFixed(1)} min`,
          }),
          property({
            id: 'inclination',
            displayName: 'Inclination',
            value: () => `${elements.inclination.toFixed(1)}°`,
          }),
        ]),
      ],
    });
  }
}

/** A telemetry point of a satellite. */
export class ChannelNode extends Node {
  constructor(satellite: Satellite, point: TelemetryPoint, telemetry: TelemetrySource) {
    const value = () => telemetry.value(satellite.id, point.id);
    const { alarmLow, warningLow, warningHigh, alarmHigh } = point.limits ?? {};
    const range = (low: number | undefined, high: number | undefined) =>
      [
        low === undefined ? '' : `below ${formatValue(point, low)}`,
        high === undefined ? '' : `above ${formatValue(point, high)}`,
      ]
        .filter(Boolean)
        .join(', ') || 'None';
    super({
      name: point.id,
      displayName: point.name,
      icon: 'mc-point',
      lookup: Lookups.keyed([TelemetryChannel, { satellite, point }], [Satellite, satellite]),
      actions: [{ folder: TELEMETRY_ACTIONS_FOLDER }],
      preferredAction: OPEN_CHART_ACTION,
      propertySets: [
        propertySet('telemetry', 'Telemetry', [
          property({
            id: 'value',
            displayName: 'Value',
            value: () => formatValue(point, value()),
          }),
          property({
            id: 'condition',
            displayName: 'Condition',
            value: () => conditionName(conditionOf(point, value())),
          }),
          ...(point.limits && !point.states
            ? [
                property({
                  id: 'warning',
                  displayName: 'Warning',
                  value: () => range(warningLow, warningHigh),
                }),
                property({
                  id: 'alarm',
                  displayName: 'Alarm',
                  value: () => range(alarmLow, alarmHigh),
                }),
              ]
            : []),
        ]),
      ],
    });
  }
}

/** The telemetry points of a satellite, by subsystem. */
function subsystemsOf(satellite: Satellite, telemetry: TelemetrySource): Children {
  const subsystems = new Map<string, TelemetryPoint[]>();
  for (const point of telemetry.points) {
    subsystems.set(point.subsystem, [...(subsystems.get(point.subsystem) ?? []), point]);
  }
  return Children.array(
    ...[...subsystems].map(
      ([name, points]) =>
        new Node({
          name,
          displayName: name,
          icon: 'folder',
          lookup: Lookups.keyed([Satellite, satellite]),
          children: Children.array(
            ...points.map((point) => new ChannelNode(satellite, point, telemetry)),
          ),
        }),
    ),
  );
}

/** A ground station. */
export class StationNode extends Node {
  constructor(readonly station: GroundStation) {
    super({
      name: station.id,
      displayName: station.name,
      icon: 'mc-station',
      lookup: Lookups.keyed([GroundStation, station]),
      propertySets: [
        propertySet('station', 'Ground station', [
          property({
            id: 'latitude',
            displayName: 'Latitude',
            value: () => formatDegrees(station.latitude, 'latitude'),
          }),
          property({
            id: 'longitude',
            displayName: 'Longitude',
            value: () => formatDegrees(station.longitude, 'longitude'),
          }),
          property({
            id: 'minElevation',
            displayName: 'Lowest elevation',
            description: 'A contact starts when a satellite climbs above this angle.',
            value: () => `${String(station.minElevation)}°`,
          }),
        ]),
      ],
    });
  }
}

/** The nodes of the Fleet view. */
export interface FleetTree {
  readonly root: Node;
  readonly satellites: Node;
  /** The node of each satellite, by id. */
  readonly byId: ReadonlyMap<string, SatelliteNode>;
}

/** The tree of a fleet: its satellites, then its ground stations. */
export function fleetTree(
  fleet: Fleet,
  sources: FleetSources,
  satellites: readonly Satellite[],
  stations: readonly GroundStation[],
): FleetTree {
  const nodes = satellites.map((s) => new SatelliteNode(s, sources));
  const satellitesNode = new Node({
    displayName: 'Satellites',
    icon: 'folder',
    children: Children.array(...nodes),
  });
  const root = new Node({
    displayName: fleet.operator,
    icon: 'mission-logo',
    children: Children.array(
      satellitesNode,
      new Node({
        displayName: 'Ground stations',
        icon: 'folder',
        children: Children.array(...stations.map((s) => new StationNode(s))),
      }),
    ),
  });
  return { root, satellites: satellitesNode, byId: new Map(nodes.map((n) => [n.satellite.id, n])) };
}
