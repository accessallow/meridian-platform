/** The layout of a screen: twelve columns, six when there is less room, and then one. */
export const GRID = `
  :host { display: block; container-type: inline-size; }
  .screen {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 8px;
  }
  .s2 { grid-column: span 2; }
  .s3 { grid-column: span 3; }
  .s4 { grid-column: span 4; }
  .s5 { grid-column: span 5; }
  .s6 { grid-column: span 6; }
  .s7 { grid-column: span 7; }
  .s8 { grid-column: span 8; }
  .tall { grid-row: span 2; }
  .note { margin: 6px 0 0; color: var(--mp-color-text-muted); font-size: var(--mp-font-size-small); }
  @container (max-width: 1080px) {
    .s2, .s3, .s4, .s5 { grid-column: span 6; }
    .s6, .s7, .s8 { grid-column: span 12; }
    .screen { grid-auto-flow: dense; }
    .tall { grid-row: auto; }
  }
  @container (max-width: 560px) {
    .screen > * { grid-column: 1 / -1; }
  }
`;
