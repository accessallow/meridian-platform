import { computed } from '@angular/core';
import { CapabilityToken, LookupBase, LookupKey } from '@meridian/core';
import { Children, Node, property, propertySet } from '@meridian/nodes';
import {
  Fleet,
  formatDegrees,
  GroundStation,
  MissionClock,
  Satellite,
  SATELLITE_ACTIONS_FOLDER,
} from '@mc/model';
import { orbitOf } from '@mc/orbit';

/** The id of the action that shows a satellite on the globe (`mc.globe`). */
export const SHOW_ON_GLOBE_ACTION = 'mc.globe.show';

/** A lookup with one object, registered under its capability. */
class CapabilityLookup<C> extends LookupBase {
  constructor(
    private readonly token: CapabilityToken<C>,
    private readonly object: C,
  ) {
    super();
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    return (key as unknown) === this.token ? [this.object as unknown as T] : [];
  }
}

/** A satellite. Its position properties follow the mission clock while something shows them. */
export class SatelliteNode extends Node {
  constructor(
    readonly satellite: Satellite,
    clock: MissionClock,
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
      lookup: new CapabilityLookup(Satellite, satellite),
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

/** A ground station. */
export class StationNode extends Node {
  constructor(readonly station: GroundStation) {
    super({
      name: station.id,
      displayName: station.name,
      icon: 'mc-station',
      lookup: new CapabilityLookup(GroundStation, station),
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
  clock: MissionClock,
  satellites: readonly Satellite[],
  stations: readonly GroundStation[],
): FleetTree {
  const nodes = satellites.map((s) => new SatelliteNode(s, clock));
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
