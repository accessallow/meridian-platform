import { TelemetrySamples } from '@mc/model';

/** The newest samples of one satellite, taken at a fixed interval; older ones are overwritten. */
export class SampleRing {
  private readonly values: ReadonlyMap<string, Float32Array>;
  private count = 0;
  private newest = 0;

  constructor(
    pointIds: readonly string[],
    private readonly capacity: number,
    private readonly interval: number,
  ) {
    this.values = new Map(pointIds.map((id) => [id, new Float32Array(capacity)]));
  }

  push(time: number, values: Readonly<Record<string, number>>): void {
    const slot = this.count % this.capacity;
    for (const [id, ring] of this.values) ring[slot] = values[id] ?? NaN;
    this.count++;
    this.newest = time;
  }

  /** The newest value of a point, or `NaN`. */
  latest(pointId: string): number {
    if (this.count === 0) return NaN;
    return this.values.get(pointId)?.[(this.count - 1) % this.capacity] ?? NaN;
  }

  /** The samples later than `after`, up to and including `until`. */
  read(pointId: string, after: number, until: number): TelemetrySamples {
    const ring = this.values.get(pointId);
    const kept = Math.min(this.count, this.capacity);
    // How many samples ago the last and the first wanted ones were taken.
    const last = Math.max(0, Math.ceil((this.newest - until) / this.interval));
    const first = Math.min(kept - 1, Math.ceil((this.newest - after) / this.interval) - 1);
    const size = ring ? Math.max(0, first - last + 1) : 0;
    const [times, values] = [new Float64Array(size), new Float32Array(size)];
    for (let i = 0; i < size; i++) {
      const ago = first - i;
      times[i] = this.newest - ago * this.interval;
      values[i] = ring?.[(this.count - 1 - ago) % this.capacity] ?? NaN;
    }
    return { times, values };
  }
}
