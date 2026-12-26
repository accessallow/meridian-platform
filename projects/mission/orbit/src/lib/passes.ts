import { elevationOf, GeoPoint, Orbit } from './orbit';

const MINUTE = 60_000;
/** Longer than any pass of a low orbit: how far to look for the ends of one. */
const LONGEST = 45 * MINUTE;
/** Ends and peaks are found to this many milliseconds. */
const PRECISION = 50;

/** One pass of a satellite over a place, in epoch milliseconds. */
export interface PassWindow {
  readonly start: number;
  /** When it stands highest. */
  readonly peak: number;
  readonly end: number;
  /** Its elevation at the peak, in degrees. */
  readonly maxElevation: number;
}

/**
 * The passes of a satellite over a place that are under way at some time between `from` and
 * `until`, in order. A pass lasts while the satellite stands at `minElevation` degrees or higher.
 *
 * It looks once a minute for the moments at which the satellite stands highest, and refines
 * those, so that a pass of a few seconds is found as well.
 */
export function passesOver(
  orbit: Orbit,
  place: GeoPoint & { readonly altitude?: number },
  minElevation: number,
  from: number,
  until: number,
): PassWindow[] {
  const elevation = (time: number) => {
    const state = orbit.stateAt(time);
    return state ? elevationOf(state, place) : -90;
  };
  const passes: PassWindow[] = [];
  const first = from - LONGEST;
  let before = elevation(first - MINUTE);
  let here = elevation(first);
  for (let time = first; time <= until + LONGEST; time += MINUTE) {
    const after = elevation(time + MINUTE);
    // Below this nothing within the minute around it can reach the horizon.
    if (here >= before && here > after && here > minElevation - 15) {
      const peak = highest(elevation, time - MINUTE, time + MINUTE);
      const maxElevation = elevation(peak);
      if (maxElevation >= minElevation) {
        const start = crossing(elevation, minElevation, peak, -MINUTE);
        const end = crossing(elevation, minElevation, peak, MINUTE);
        if (end > from && start < until) passes.push({ start, peak, end, maxElevation });
      }
    }
    before = here;
    here = after;
  }
  return passes;
}

/** The time of the highest value between `low` and `high`, where there is one peak. */
function highest(value: (time: number) => number, low: number, high: number): number {
  let [a, b] = [low, high];
  while (b - a > PRECISION) {
    const third = (b - a) / 3;
    if (value(a + third) < value(b - third)) a += third;
    else b -= third;
  }
  return Math.round((a + b) / 2);
}

/** The time at which `value` falls to `level`, going from `peak` in the direction of `step`. */
function crossing(
  value: (time: number) => number,
  level: number,
  peak: number,
  step: number,
): number {
  let above = peak;
  let below = peak + step;
  while (value(below) >= level && Math.abs(below - peak) < LONGEST) {
    above = below;
    below += step;
  }
  while (Math.abs(below - above) > PRECISION) {
    const middle = (above + below) / 2;
    if (value(middle) >= level) above = middle;
    else below = middle;
  }
  return Math.round(above);
}
