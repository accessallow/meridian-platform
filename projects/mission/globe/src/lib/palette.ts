/** The colours that the globe and the map are drawn in, taken from the theme's design tokens. */
export interface MapPalette {
  readonly ocean: string;
  readonly land: string;
  readonly coast: string;
  readonly grid: string;
  /** What the night leaves of a colour: the two are multiplied. */
  readonly night: string;
  /** The glow around the globe. */
  readonly air: string;
  readonly text: string;
  readonly muted: string;
  /** The discs of the satellites, and the edge around names. */
  readonly surface: string;
  readonly border: string;
  /** The satellite in focus, and orbits. */
  readonly focus: string;
  readonly station: string;
  readonly contact: string;
  readonly alarm: string;
  readonly warning: string;
}

/** Reads the palette from design tokens, with `token('color-accent')`. */
export function mapPalette(token: (name: string) => string): MapPalette {
  return {
    ocean: token('color-map-ocean'),
    land: token('color-map-land'),
    coast: token('color-map-coast'),
    grid: token('color-map-grid'),
    night: token('color-map-night'),
    air: token('color-map-air'),
    text: token('color-text'),
    muted: token('color-text-muted'),
    surface: token('color-surface'),
    border: token('color-control-border'),
    focus: token('color-accent'),
    station: token('color-flow-radio'),
    contact: token('color-flow-telemetry'),
    alarm: token('color-danger'),
    warning: token('color-warning'),
  };
}

/** Reads the palette from the tokens in effect on `element`. */
export function paletteOf(element: Element): MapPalette {
  const style = getComputedStyle(element);
  return mapPalette((name) => style.getPropertyValue(`--mp-${name}`).trim());
}
