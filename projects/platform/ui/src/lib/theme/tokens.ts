/** Design token values by custom property name without the `--mp-` prefix. */
export type TokenSet = Readonly<Record<string, string>>;

/** Tokens that do not depend on the theme. */
export const BASE_TOKENS: TokenSet = {
  'font-family': "system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif",
  'font-family-mono': "ui-monospace, 'Cascadia Mono', Consolas, monospace",
  'font-size': '13px',
  'font-size-small': '12px',
  'line-height': '1.4',
  'space-1': '2px',
  'space-2': '4px',
  'space-3': '8px',
  'space-4': '12px',
  'space-5': '16px',
  radius: '3px',
  'control-height': '24px',
  'icon-size': '16px',
};

/** The light theme's colours. */
export const LIGHT_TOKENS: TokenSet = {
  'color-background': '#f3f3f3',
  'color-surface': '#ffffff',
  'color-chrome': '#e9e9eb',
  'color-text': '#1e1e1e',
  'color-text-muted': '#5a5a5a',
  'color-text-disabled': '#8c8c8c',
  'color-border': '#c4c4c8',
  'color-control-border': '#808085',
  'color-accent': '#0b5cad',
  'color-accent-text': '#ffffff',
  'color-hover': 'rgba(0, 0, 0, 0.07)',
  'color-pressed': 'rgba(0, 0, 0, 0.14)',
  'color-selected': '#cce0f7',
  'color-focus': '#0b5cad',
  'color-danger': '#b3261e',
  'color-warning': '#8a5300',
  'color-syntax-keyword': '#8a2d8a',
  'color-syntax-string': '#1d6b22',
  'color-syntax-number': '#9a4a00',
  'color-syntax-comment': '#5e6b5e',
  'color-syntax-name': '#0b5cad',
  'shadow-popup': '0 4px 16px rgba(0, 0, 0, 0.2)',
};

/** The dark theme's colours. */
export const DARK_TOKENS: TokenSet = {
  'color-background': '#1f1f22',
  'color-surface': '#26262a',
  'color-chrome': '#2f2f34',
  'color-text': '#e6e6e6',
  'color-text-muted': '#b4b4b9',
  'color-text-disabled': '#77777c',
  'color-border': '#47474d',
  'color-control-border': '#7c7c84',
  'color-accent': '#4c9be8',
  'color-accent-text': '#0d1b2a',
  'color-hover': 'rgba(255, 255, 255, 0.08)',
  'color-pressed': 'rgba(255, 255, 255, 0.16)',
  'color-selected': '#24476b',
  'color-focus': '#6aaef0',
  'color-danger': '#f2857b',
  'color-warning': '#e3b15a',
  'color-syntax-keyword': '#df8be0',
  'color-syntax-string': '#7fcf86',
  'color-syntax-number': '#e8a860',
  'color-syntax-comment': '#9aa79a',
  'color-syntax-name': '#6aaef0',
  'shadow-popup': '0 4px 16px rgba(0, 0, 0, 0.6)',
};

/** High-contrast overrides of the light theme: stronger text and borders. */
export const HIGH_CONTRAST_LIGHT_TOKENS: TokenSet = {
  'color-background': '#ffffff',
  'color-surface': '#ffffff',
  'color-chrome': '#ffffff',
  'color-text': '#000000',
  'color-text-muted': '#2b2b2b',
  'color-text-disabled': '#595959',
  'color-border': '#000000',
  'color-control-border': '#000000',
  'color-accent': '#003f80',
  'color-selected': '#bcd8ff',
  'color-focus': '#000000',
  'color-danger': '#8c0000',
  'color-warning': '#5c3600',
  'color-syntax-keyword': '#5c0060',
  'color-syntax-string': '#0a4a10',
  'color-syntax-number': '#6a3500',
  'color-syntax-comment': '#3a3a3a',
  'color-syntax-name': '#003f80',
};

/** High-contrast overrides of the dark theme. */
export const HIGH_CONTRAST_DARK_TOKENS: TokenSet = {
  'color-background': '#000000',
  'color-surface': '#000000',
  'color-chrome': '#000000',
  'color-text': '#ffffff',
  'color-text-muted': '#e0e0e0',
  'color-text-disabled': '#a6a6a6',
  'color-border': '#ffffff',
  'color-control-border': '#ffffff',
  'color-accent': '#8cc4ff',
  'color-accent-text': '#000000',
  'color-selected': '#1f4f80',
  'color-focus': '#ffff00',
  'color-danger': '#ff9c94',
  'color-warning': '#ffd27a',
  'color-syntax-keyword': '#f0b0f0',
  'color-syntax-string': '#a8f0a8',
  'color-syntax-number': '#ffd27a',
  'color-syntax-comment': '#c8c8c8',
  'color-syntax-name': '#8cc4ff',
};

/** The compact (default) and comfortable densities. */
export const COMFORTABLE_TOKENS: TokenSet = {
  'font-size': '14px',
  'control-height': '30px',
  'space-2': '6px',
  'space-3': '10px',
};

/** CSS declarations for `tokens`. */
export function declarations(tokens: TokenSet): string {
  return Object.entries(tokens)
    .map(([name, value]) => `--mp-${name}: ${value};`)
    .join(' ');
}

/**
 * The theme rules for a light and a dark token set: light on `:root`, dark when the operating
 * system prefers it (unless `data-mp-theme="light"` forces light) or when `data-mp-theme="dark"`.
 * `scope` narrows the selectors, for example to `[data-mp-contrast='high']`.
 */
export function themeRules(
  light: TokenSet,
  dark: TokenSet,
  scope = '',
  colorScheme = false,
): string {
  const scheme = (value: string) => (colorScheme ? ` color-scheme: ${value};` : '');
  const rules: string[] = [];
  if (Object.keys(light).length) {
    rules.push(`:root${scope} {${scheme('light')} ${declarations(light)} }`);
  }
  if (Object.keys(dark).length) {
    const body = `{${scheme('dark')} ${declarations(dark)} }`;
    rules.push(
      `@media (prefers-color-scheme: dark) { :root${scope}:not([data-mp-theme='light']) ${body} }`,
      `:root${scope}[data-mp-theme='dark'] ${body}`,
    );
  }
  return rules.join('\n');
}

/** Every platform theme rule: base tokens, light and dark, high contrast, comfortable density. */
export function platformThemeCss(): string {
  return [
    themeRules({ ...BASE_TOKENS, ...LIGHT_TOKENS }, DARK_TOKENS, '', true),
    themeRules(HIGH_CONTRAST_LIGHT_TOKENS, HIGH_CONTRAST_DARK_TOKENS, "[data-mp-contrast='high']"),
    `:root[data-mp-density='comfortable'] { ${declarations(COMFORTABLE_TOKENS)} }`,
  ].join('\n');
}

const SRGB = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** The relative luminance of a `#rgb` or `#rrggbb` colour (WCAG 2.2). */
export function relativeLuminance(hex: string): number {
  const match = SRGB.exec(hex.trim());
  if (!match?.[1]) throw new Error(`Not a hex colour: ${hex}`);
  const digits = match[1].length === 3 ? match[1].replace(/./g, (d) => d + d) : match[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(digits.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** The WCAG contrast ratio of two hex colours, from 1 to 21. */
export function contrastRatio(foreground: string, background: string): number {
  const [light, dark] = [relativeLuminance(foreground), relativeLuminance(background)].sort(
    (a, b) => b - a,
  );
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/** A foreground and background token pair and the contrast it needs. */
export interface ContrastRequirement {
  readonly foreground: string;
  readonly background: string;
  /** 4.5 for text (WCAG 1.4.3), 3 for focus indicators and control borders (1.4.11). */
  readonly minimum: number;
}

/**
 * The pairs the themes must meet. `color-control-border` (the edge of fields, selects and
 * buttons) needs 3:1 in every theme; `color-border` only divides panels and may stay subtle.
 */
export const CONTRAST_REQUIREMENTS: readonly ContrastRequirement[] = [
  ...['color-background', 'color-surface', 'color-chrome', 'color-selected'].map((background) => ({
    foreground: 'color-text',
    background,
    minimum: 4.5,
  })),
  // Secondary text (descriptions, shortcuts) stays on selected rows and hovered menu items.
  { foreground: 'color-text-muted', background: 'color-selected', minimum: 4.5 },
  ...['color-background', 'color-surface', 'color-chrome'].flatMap((background) => [
    { foreground: 'color-text-muted', background, minimum: 4.5 },
    { foreground: 'color-danger', background, minimum: 4.5 },
    { foreground: 'color-warning', background, minimum: 4.5 },
    { foreground: 'color-accent', background, minimum: 4.5 },
    { foreground: 'color-focus', background, minimum: 3 },
    { foreground: 'color-control-border', background, minimum: 3 },
  ]),
  { foreground: 'color-accent-text', background: 'color-accent', minimum: 4.5 },
  // Source text is shown on the surface.
  ...['keyword', 'string', 'number', 'comment', 'name'].map((kind) => ({
    foreground: `color-syntax-${kind}`,
    background: 'color-surface',
    minimum: 4.5,
  })),
];

/**
 * Checks a theme's token pairs and returns the failures, for example
 * `['color-text-muted on color-chrome: 3.9 < 4.5']`. Run it on branded tokens too.
 */
export function checkContrast(
  tokens: TokenSet,
  requirements: readonly ContrastRequirement[] = CONTRAST_REQUIREMENTS,
): string[] {
  const failures: string[] = [];
  for (const { foreground, background, minimum } of requirements) {
    const fg = tokens[foreground];
    const bg = tokens[background];
    if (!fg || !bg || !SRGB.test(fg) || !SRGB.test(bg)) continue;
    const ratio = contrastRatio(fg, bg);
    if (ratio < minimum) {
      failures.push(`${foreground} on ${background}: ${ratio.toFixed(2)} < ${String(minimum)}`);
    }
  }
  return failures;
}
