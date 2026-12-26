import {
  directionOf,
  hiddenByEarth,
  nearestTarget,
  toGlobe,
  turnBetween,
  visibleStep,
} from './globe-math';

describe('globe geometry', () => {
  it('points x at Greenwich, y at 90° E and z north', () => {
    const at = (latitude: number, longitude: number) => {
      const { x, y, z } = directionOf({ latitude, longitude });
      return [x, y, z].map((v) => Math.round(v * 1000) / 1000 + 0);
    };
    expect(at(0, 0)).toEqual([1, 0, 0]);
    expect(at(0, 90)).toEqual([0, 1, 0]);
    expect(at(90, 0)).toEqual([0, 0, 1]);
    expect(toGlobe({ x: 6371, y: 0, z: -12742 })).toEqual({ x: 1, y: 0, z: -2 });
  });

  it('draws again only when a satellite has visibly moved', () => {
    const usual = visibleStep(500, 40, 3.4);
    expect(usual).toBeGreaterThan(200);
    expect(usual).toBeLessThan(2000);
    // Nearer, or on a larger canvas, the same movement covers more pixels.
    expect(visibleStep(500, 40, 1.4)).toBeLessThan(usual / 4);
    expect(visibleStep(1000, 40, 3.4)).toBeCloseTo(usual / 2);
    // At 60 times real time, every frame (16 ms) is drawn.
    expect(16 * 60).toBeGreaterThan(usual);
  });

  it('knows what the Earth hides', () => {
    const eye = { x: 3, y: 0, z: 0 };
    expect(hiddenByEarth(eye, { x: 1.1, y: 0, z: 0 })).toBe(false);
    expect(hiddenByEarth(eye, { x: -1.1, y: 0, z: 0 })).toBe(true);
    // Behind the Earth's centre, but beside its disc.
    expect(hiddenByEarth(eye, { x: -0.2, y: 1.3, z: 0 })).toBe(false);
  });

  it('picks the nearest target within reach', () => {
    const targets = [
      { value: 'a', x: 10, y: 10 },
      { value: 'b', x: 20, y: 10 },
    ];
    expect(nearestTarget(targets, 17, 10)).toBe('b');
    expect(nearestTarget(targets, 100, 10)).toBeNull();
  });

  it('turns the short way round', () => {
    const [half] = turnBetween([3, 0], [-3, 0.4], 0.5);
    expect(half).toBeCloseTo(Math.PI, 5);
    const [lon, lat] = turnBetween([3, 0], [-3, 0.4], 1);
    expect(lon).toBeCloseTo(2 * Math.PI - 3, 5);
    expect(lat).toBeCloseTo(0.4, 5);
  });
});
