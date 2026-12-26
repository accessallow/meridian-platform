import { bringIn, inWindow, moveBy, WHOLE_MAP, zoomAt } from './map-window';

describe('the window on the map', () => {
  it('keeps the place under the pointer where it is', () => {
    const before = zoomAt(WHOLE_MAP, 2, 0.3, 0.6);
    const place = { x: before.x + 0.4 / before.zoom, y: before.y + 0.7 / before.zoom };
    const after = zoomAt(before, 1.5, 0.4, 0.7);
    expect(after.zoom).toBe(3);
    const { left, top } = inWindow(after, place.x, place.y);
    expect(left).toBeCloseTo(0.4);
    expect(top).toBeCloseTo(0.7);
  });

  it('never leaves the map', () => {
    expect(zoomAt(WHOLE_MAP, 0.5)).toEqual(WHOLE_MAP);
    expect(moveBy(WHOLE_MAP, 3, -3)).toEqual(WHOLE_MAP);
    expect(moveBy(zoomAt(WHOLE_MAP, 4), 9, 9)).toEqual({ zoom: 4, x: 0.75, y: 0.75 });
    // Zooming out at an edge comes back to the whole map.
    expect(zoomAt({ zoom: 4, x: 0.75, y: 0 }, 0.1, 1, 0)).toEqual(WHOLE_MAP);
    expect(zoomAt(WHOLE_MAP, 1000).zoom).toBe(12);
  });

  it('brings a place in only when it is outside', () => {
    const window = { zoom: 4, x: 0, y: 0 };
    expect(bringIn(window, 0.1, 0.1)).toBe(window);
    const moved = bringIn(window, 0.5, 0.5);
    expect(inWindow(moved, 0.5, 0.5)).toEqual({ left: 0.5, top: 0.5 });
  });
});
