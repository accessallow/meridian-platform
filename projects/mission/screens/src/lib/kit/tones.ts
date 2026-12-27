/** What a colour says. Each is a token of `@mc/branding`; none stands without a word or a shape. */
export type Tone =
  | 'good'
  | 'warn'
  | 'bad'
  | 'info'
  | 'data'
  | 'power'
  | 'heat'
  | 'operator'
  | 'radio'
  | 'muted'
  | 'plain';

/** Styles that give an element with a tone as its class the custom property `--tone`. */
export const TONES = `
  .good { --tone: var(--mp-color-flow-done, var(--mp-color-text)); }
  .warn, .power { --tone: var(--mp-color-flow-power, var(--mp-color-warning)); }
  .bad { --tone: var(--mp-color-danger); }
  .info { --tone: var(--mp-color-flow-command, var(--mp-color-accent)); }
  .data { --tone: var(--mp-color-flow-telemetry, var(--mp-color-accent)); }
  .heat { --tone: var(--mp-color-flow-heat, var(--mp-color-warning)); }
  .operator { --tone: var(--mp-color-flow-operator, var(--mp-color-accent)); }
  .radio { --tone: var(--mp-color-flow-radio, var(--mp-color-accent)); }
  .muted { --tone: var(--mp-color-text-muted); }
  .plain { --tone: var(--mp-color-text); }
`;

/** Styles that every drawing shares: thin lines, and text in the colours of text. */
export const DRAWING = `
  ${TONES}
  :host { display: block; min-inline-size: 0; }
  svg { display: block; inline-size: 100%; font-size: 12px; font-variant-numeric: tabular-nums; }
  text { fill: var(--mp-color-text); }
  text.quiet { fill: var(--mp-color-text-muted); font-size: 11px; }
  text.strong { font-weight: 600; }
  .halo { paint-order: stroke; stroke: var(--mp-color-surface); stroke-width: 4px; stroke-linejoin: round; }
  .mid { text-anchor: middle; }
  .end { text-anchor: end; }
  .line { fill: none; stroke: var(--tone, var(--mp-color-border)); stroke-width: 1.8; }
  .grid { fill: none; stroke: var(--mp-color-border); stroke-width: 1; }
  .frame { fill: none; stroke: var(--mp-color-control-border); stroke-width: 1; }
  .fill { fill: var(--tone); }
  .soft { fill: var(--tone); fill-opacity: 0.22; }
  .body { fill: var(--mp-color-background); stroke: var(--tone); stroke-width: 1.6; }
  .dash { stroke-dasharray: 5 4; }
  .dots { stroke-dasharray: 2 5; stroke-linecap: round; }
`;
