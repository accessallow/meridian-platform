import { signal } from '@angular/core';
import { Fleet, GroundStation, OrbitalElements, Satellite } from '@mc/model';

const EPOCH = '2027-01-15T06:00:00Z';

/** A nearly circular low orbit: the inclination, the plane, the place in it and the pace. */
function orbit(
  inclination: number,
  raan: number,
  meanAnomaly: number,
  meanMotion: number,
): OrbitalElements {
  return {
    epoch: EPOCH,
    inclination,
    raan,
    eccentricity: 0.0011,
    argumentOfPerigee: 90,
    meanAnomaly,
    meanMotion,
    bstar: 0.00003,
  };
}

/**
 * The fleet. Everything here is invented: three imaging satellites share a sun-synchronous
 * plane, two radar satellites watch the middle latitudes and one measures the oceans.
 */
export const SATELLITES: readonly Satellite[] = [
  {
    id: 'kestrel-1',
    name: 'Kestrel 1',
    payload: 'Optical imaging',
    launched: '2023-04-18',
    mass: 480,
    elements: orbit(97.8, 335, 0, 14.89),
  },
  {
    id: 'kestrel-2',
    name: 'Kestrel 2',
    payload: 'Optical imaging',
    launched: '2023-04-18',
    mass: 480,
    elements: orbit(97.8, 335, 120, 14.89),
  },
  {
    id: 'kestrel-3',
    name: 'Kestrel 3',
    payload: 'Optical imaging',
    launched: '2024-09-02',
    mass: 495,
    elements: orbit(97.8, 335, 240, 14.89),
  },
  {
    id: 'heron-1',
    name: 'Heron 1',
    payload: 'Radar imaging',
    launched: '2024-02-11',
    mass: 1210,
    elements: orbit(52, 60, 40, 15.05),
  },
  {
    id: 'heron-2',
    name: 'Heron 2',
    payload: 'Radar imaging',
    launched: '2025-06-27',
    mass: 1235,
    elements: orbit(52, 240, 130, 15.05),
  },
  {
    id: 'petrel-1',
    name: 'Petrel 1',
    payload: 'Ocean altimetry',
    launched: '2025-11-05',
    mass: 760,
    elements: orbit(66, 140, 210, 13.2),
  },
];

/** The ground stations, invented too. */
export const STATIONS: readonly GroundStation[] = [
  station('northlight', 'Northlight', 69.6, 19.2, 0.1),
  station('frost-bay', 'Frost Bay', 64.8, -147.5, 0.2),
  station('ghat-ridge', 'Ghat Ridge', 13.1, 77.5, 0.9),
  station('sierra-alta', 'Sierra Alta', -33.1, -70.7, 0.7),
  station('tasman-reach', 'Tasman Reach', -43.1, 147.3, 0.1),
];

function station(
  id: string,
  name: string,
  latitude: number,
  longitude: number,
  altitude: number,
): GroundStation {
  return { id, name, latitude, longitude, altitude, minElevation: 5 };
}

/** The simulated fleet. */
export class SimulatedFleet implements Fleet {
  readonly operator = 'Meridian Earth';
  readonly satellites = signal(SATELLITES).asReadonly();
  readonly stations = signal(STATIONS).asReadonly();
}
