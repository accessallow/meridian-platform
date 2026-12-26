/** The colours a map is drawn in, taken from the theme's design tokens. */
export interface MapPalette {
  readonly space: string;
  readonly ocean: string;
  readonly grid: string;
  readonly land: string;
  readonly coast: string;
  readonly night: string;
  readonly text: string;
  readonly satellite: string;
  readonly focus: string;
  readonly station: string;
}

type Rgb = readonly [number, number, number];

function parse(hex: string): Rgb {
  const digits = /^#([0-9a-f]{6})$/i.exec(hex.trim())?.[1] ?? '808080';
  const value = parseInt(digits, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** The colour `share` (0 to 1) of the way from `from` to `to`, both `#rrggbb`. */
export function mix(from: string, to: string, share: number): string {
  const [a, b] = [parse(from), parse(to)];
  const channel = (i: 0 | 1 | 2) =>
    Math.round(a[i] + (b[i] - a[i]) * share)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/** Derives the palette from design tokens, read with `token('color-accent')`. */
export function mapPalette(token: (name: string) => string): MapPalette {
  const background = token('color-background');
  const text = token('color-text');
  const accent = token('color-accent');
  const ocean = mix(background, accent, 0.14);
  return {
    space: background,
    ocean,
    grid: mix(ocean, text, 0.1),
    land: mix(background, text, 0.22),
    coast: mix(background, text, 0.5),
    night: 'rgba(0, 0, 0, 0.32)',
    text,
    satellite: accent,
    focus: token('color-warning'),
    station: token('color-text-muted'),
  };
}

/** Reads the palette from the tokens in effect on `element`. */
export function paletteOf(element: Element): MapPalette {
  const style = getComputedStyle(element);
  return mapPalette((name) => style.getPropertyValue(`--mp-${name}`));
}
