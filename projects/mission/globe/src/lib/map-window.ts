/** The part of the map that is shown. `x` and `y` are its left top corner, 0 to 1 of the map. */
export interface MapWindow {
  /** 1 shows the whole map. */
  readonly zoom: number;
  readonly x: number;
  readonly y: number;
}

export const WHOLE_MAP: MapWindow = { zoom: 1, x: 0, y: 0 };
const MOST = 12;

/** Keeps the window inside the map. */
function inside({ zoom, x, y }: MapWindow): MapWindow {
  const last = 1 - 1 / zoom;
  return { zoom, x: Math.min(last, Math.max(0, x)), y: Math.min(last, Math.max(0, y)) };
}

/**
 * Magnifies by `factor`. What is at (`left`, `top`), 0 to 1 of the window, stays where it is: the
 * place under the pointer, or the middle.
 */
export function zoomAt(window: MapWindow, factor: number, left = 0.5, top = 0.5): MapWindow {
  const zoom = Math.min(MOST, Math.max(1, window.zoom * factor));
  const gain = 1 / window.zoom - 1 / zoom;
  return inside({ zoom, x: window.x + left * gain, y: window.y + top * gain });
}

/** Moves by parts of the window: `left` 1 shows what was just outside its right edge. */
export function moveBy(window: MapWindow, left: number, top: number): MapWindow {
  const { zoom, x, y } = window;
  return inside({ zoom, x: x + left / zoom, y: y + top / zoom });
}

/** Where a place of the map is in the window, both 0 to 1. Outside the window it is beyond that. */
export function inWindow(window: MapWindow, x: number, y: number): { left: number; top: number } {
  return { left: (x - window.x) * window.zoom, top: (y - window.y) * window.zoom };
}

/** Moves a place of the map into the middle, unless it is in the window already. */
export function bringIn(window: MapWindow, x: number, y: number): MapWindow {
  const { left, top } = inWindow(window, x, y);
  if (left >= 0 && left <= 1 && top >= 0 && top <= 1) return window;
  return moveBy(window, left - 0.5, top - 0.5);
}
