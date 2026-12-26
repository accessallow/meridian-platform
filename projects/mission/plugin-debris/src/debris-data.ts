import { OrbitalElements } from '@mc/model';

/** What is left of a mission, and still in orbit. */
export type DebrisKind = 'Fragment' | 'Rocket stage' | 'Defunct satellite';

/** An object that nobody can steer. */
export interface DebrisObject {
  readonly id: string;
  readonly name: string;
  readonly kind: DebrisKind;
  readonly elements: OrbitalElements;
}

/** Inclination, ascending node, eccentricity, perigee, anomaly, revolutions a day, drag. */
type Row = readonly [number, number, number, number, number, number, number];

function object(number: number, kind: DebrisKind, row: Row): DebrisObject {
  const [inclination, raan, eccentricity, argumentOfPerigee, meanAnomaly, meanMotion, bstar] = row;
  return {
    id: String(number),
    name: `${kind} ${String(number)}`,
    kind,
    elements: {
      epoch: '2027-01-15T06:00:00Z',
      inclination,
      raan,
      eccentricity,
      argumentOfPerigee,
      meanAnomaly,
      meanMotion,
      bstar,
    },
  };
}

/**
 * The catalogue. Every object is invented. The orbits of the first ones were fitted to pass a
 * satellite of the fleet at a chosen time and distance; the others only share its heights.
 */
export const DEBRIS: readonly DebrisObject[] = [
  object(90107, 'Fragment', [74, 78.0076, 0.0021, 40, 82.2597, 15.02444524, 0.0002]),
  object(90144, 'Rocket stage', [82.6, 154.8349, 0.0032, 110, 351.8062, 14.87998954, 0.0001]),
  object(90181, 'Fragment', [65.8, 168.1639, 0.0044, 200, 117.6348, 14.83005799, 0.0002]),
  object(90218, 'Fragment', [82.9, 323.9657, 0.0019, 310, 156.2987, 13.17733635, 0.00005]),
  object(90255, 'Defunct satellite', [98.7, 245.3247, 0.0028, 150, 73.2693, 14.99354552, 0.0001]),
  object(90292, 'Fragment', [71, 157.0848, 0.0035, 80, 182.4809, 14.83872257, 0.0002]),
  object(90329, 'Fragment', [98.9, 156.4343, 0.0015, 20, 137.1169, 14.91715044, 0.00005]),
  object(90366, 'Rocket stage', [63.4, 7.4108, 0.004, 260, 245.0912, 15.18378383, 0.0001]),
  object(90403, 'Fragment', [97.2, 103.9402, 0.0024, 170, 134.6564, 13.21029053, 0.00008]),
  object(90440, 'Fragment', [74.1, 337.0614, 0.0038, 95, 113.4613, 14.89862911, 0.0002]),
  object(90477, 'Defunct satellite', [82.5, 255.6191, 0.0012, 330, 246.7053, 15.04766971, 0.0001]),
  object(90514, 'Fragment', [65.62, 63.76, 0.0023, 17, 220.57, 14.8433, 0.00023]),
  object(90551, 'Fragment', [74.14, 176.06, 0.0042, 202, 186.63, 14.9239, 0.00021]),
  object(90588, 'Rocket stage', [82.69, 275.61, 0.0011, 81, 221.44, 15.048, 0.0001]),
  object(90625, 'Fragment', [82.99, 313.62, 0.0044, 353, 4.66, 13.2295, 0.00016]),
  object(90662, 'Fragment', [71.1, 199.77, 0.0022, 58, 149.9, 14.9737, 0.00007]),
  object(90699, 'Defunct satellite', [98.41, 71.98, 0.006, 141, 54.43, 15.0454, 0.0001]),
  object(90736, 'Fragment', [97.4, 185.41, 0.0027, 121, 64.21, 14.8377, 0.00009]),
  object(90773, 'Fragment', [51.76, 329.92, 0.0027, 32, 201.57, 13.2282, 0.00007]),
  object(90810, 'Rocket stage', [63.33, 215.36, 0.0008, 47, 312.02, 15.042, 0.0001]),
  object(90847, 'Fragment', [99.27, 30.34, 0.0063, 57, 202.98, 15.0044, 0.00013]),
  object(90884, 'Fragment', [86.52, 118.8, 0.0009, 244, 276.12, 14.8928, 0.00011]),
  object(90921, 'Defunct satellite', [66.1, 196.07, 0.0031, 8, 316.89, 13.2073, 0.00009]),
  object(90958, 'Fragment', [65.69, 157.16, 0.0018, 41, 19.96, 14.9945, 0.00007]),
  object(90995, 'Fragment', [73.99, 17.85, 0.0063, 141, 150.63, 14.8522, 0.00012]),
  object(91032, 'Rocket stage', [82.48, 349.66, 0.0059, 57, 2.34, 14.887, 0.00011]),
  object(91069, 'Fragment', [82.78, 164.86, 0.0046, 158, 340.95, 13.1972, 0.0001]),
  object(91106, 'Fragment', [71.15, 161.96, 0.0041, 151, 109.26, 14.942, 0.00021]),
  object(91143, 'Defunct satellite', [98.64, 290.98, 0.0044, 312, 182.59, 14.8565, 0.00012]),
  object(91180, 'Fragment', [97.5, 104.34, 0.0056, 241, 235.55, 14.9371, 0.00021]),
  object(91217, 'Fragment', [51.58, 67.3, 0.0066, 109, 147.39, 13.1749, 0.0002]),
  object(91254, 'Rocket stage', [63.57, 246.63, 0.0015, 325, 227.72, 15.0245, 0.00016]),
  object(91291, 'Fragment', [98.96, 133.41, 0.0037, 181, 71.97, 15.0543, 0.00018]),
  object(91328, 'Fragment', [86.36, 255.91, 0.0065, 76, 85.21, 14.9249, 0.00022]),
  object(91365, 'Defunct satellite', [65.99, 75.16, 0.0064, 250, 70.88, 13.2308, 0.00022]),
];
