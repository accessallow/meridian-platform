import {
  MapContext,
  outlines,
  paintBaseMap,
  paintNight,
  paintPath,
  splitAtEdge,
} from './map-painter';
import { mapPalette } from './palette';

/** Every colour is the name of its token. */
const PALETTE = mapPalette((name) => name);

/** Records the points of every path that is stroked or filled. */
function recorder() {
  const paths: { kind: 'fill' | 'stroke'; color: unknown; points: [number, number][] }[] = [];
  let points: [number, number][] = [];
  const add = (x: number, y: number) => {
    points.push([x, y]);
  };
  const context: MapContext = {
    fillStyle: '',
    strokeStyle: '',
    globalCompositeOperation: 'source-over',
    lineWidth: 1,
    lineJoin: 'miter',
    beginPath: () => {
      points = [];
    },
    closePath: () => undefined,
    moveTo: add,
    lineTo: add,
    fillRect: () => undefined,
    setLineDash: () => undefined,
    fill: () => {
      paths.push({ kind: 'fill', color: context.fillStyle, points });
    },
    stroke: () => {
      paths.push({ kind: 'stroke', color: context.strokeStyle, points });
    },
  };
  return { context, paths };
}

describe('the base map', () => {
  it('draws the grid, the land and the coasts', () => {
    const { context, paths } = recorder();
    paintBaseMap(context, 360, 180, PALETTE);
    expect(paths.map((p) => [p.kind, p.color])).toEqual([
      ['stroke', PALETTE.grid],
      ['fill', PALETTE.land],
      ['stroke', PALETTE.coast],
    ]);
    const land = paths[1]?.points ?? [];
    expect(land.length).toBeGreaterThan(4000);
    expect(land.every(([, y]) => y >= 0 && y <= 180)).toBe(true);
  });

  it('draws a grid line every so many degrees', () => {
    const lines = (step: number) => {
      const { context, paths } = recorder();
      paintBaseMap(context, 360, 180, PALETTE, step);
      return (paths[0]?.points.length ?? 0) / 2;
    };
    expect(lines(30)).toBe(11 + 5);
    expect(lines(15)).toBe(23 + 11);
  });

  it('draws no outline across the whole map', () => {
    for (const { points } of outlines()) {
      points.slice(1).forEach(([longitude, latitude], i) => {
        // Only along the pole, below everything.
        if (latitude > -90) {
          expect(Math.abs(longitude - (points[i]?.[0] ?? 0))).toBeLessThan(180);
        }
      });
    }
  });

  it('draws an island on 180° at both edges of the map', () => {
    const [left, right, ...others] = outlines([[-1790, 0, 1790, 0, 1790, 10, -1790, 10, -1790, 0]]);
    expect(others).toEqual([]);
    const reach = (points: readonly (readonly [number, number])[] = []) => [
      Math.min(...points.map(([x]) => x)),
      Math.max(...points.map(([x]) => x)),
    ];
    expect(reach(left?.points)).toEqual([-181, -179]);
    expect(reach(right?.points)).toEqual([179, 181]);
  });

  it('fills Antarctica down to the South Pole', () => {
    const pole = outlines().filter(({ points }) => points.some(([, latitude]) => latitude === -90));
    expect(pole).toHaveLength(1);
    expect(pole[0]?.points.slice(-2)).toEqual([
      [180, -90],
      [-180, -90],
    ]);
  });
});

describe('the night', () => {
  it('covers the pole that the Sun does not reach', () => {
    for (const [latitude, pole] of [
      [23, 180],
      [-23, 0],
    ] as const) {
      const { context, paths } = recorder();
      paintNight(context, 360, 180, PALETTE, { latitude, longitude: 0 });
      const points = paths[0]?.points ?? [];
      expect(points[0]).toEqual([0, pole]);
      // At the Sun's longitude it is noon: night starts beyond the polar circle.
      const noon = points.find(([x]) => x === 180);
      expect(noon?.[1]).toBeCloseTo(latitude > 0 ? 157 : 23, 0);
    }
  });
});

describe('paths across the edge of the map', () => {
  it('are cut there, and each piece reaches the edge', () => {
    const pieces = splitAtEdge([
      { latitude: 0, longitude: 170 },
      { latitude: 10, longitude: -170 },
      { latitude: 20, longitude: 170 },
    ]);
    expect(pieces).toEqual([
      [
        { latitude: 0, longitude: 170 },
        { latitude: 5, longitude: 180 },
      ],
      [
        { latitude: 5, longitude: -180 },
        { latitude: 10, longitude: -170 },
        { latitude: 15, longitude: -180 },
      ],
      [
        { latitude: 15, longitude: 180 },
        { latitude: 20, longitude: 170 },
      ],
    ]);
  });

  it('never draw a line across the whole map', () => {
    const { context, paths } = recorder();
    const points = Array.from({ length: 60 }, (_, i) => ({
      latitude: i - 30,
      longitude: ((i * 25 + 180) % 360) - 180,
    }));
    const style = { color: '#ff0000', width: 1 };
    paintPath(context, 360, 180, points, style);
    expect(paths).toHaveLength(1);
    expect(splitAtEdge(points).length).toBeGreaterThan(3);
    for (const piece of splitAtEdge(points)) {
      piece.slice(1).forEach((p, i) => {
        expect(Math.abs(p.longitude - (piece[i]?.longitude ?? 0))).toBeLessThanOrEqual(25);
      });
    }
  });
});
