/** Styles shared by the row-based explorer views. */
export const ROW_STYLES = `
  :host {
    display: flex;
    flex-direction: column;
    min-block-size: 0;
    block-size: 100%;
    color: var(--mp-color-text);
    background: var(--mp-color-surface);
  }
  .mp-viewport {
    position: relative;
    flex: 1 1 auto;
    min-block-size: 0;
    overflow: auto;
    outline: none;
  }
  .mp-viewport:focus-visible {
    box-shadow: inset 0 0 0 2px var(--mp-color-focus);
  }
  .mp-spacer {
    position: relative;
    min-inline-size: 100%;
  }
  .mp-window {
    position: absolute;
    inset-inline: 0;
    inset-block-start: 0;
  }
  .mp-row {
    display: flex;
    align-items: center;
    gap: var(--mp-space-1);
    box-sizing: border-box;
    padding-inline-end: var(--mp-space-3);
    white-space: nowrap;
    cursor: default;
    user-select: none;
  }
  .mp-row:hover {
    background: var(--mp-color-hover);
  }
  .mp-row[aria-selected='true'] {
    background: var(--mp-color-selected);
  }
  .mp-viewport:focus-within .mp-row.mp-focused {
    outline: 2px solid var(--mp-color-focus);
    outline-offset: -2px;
  }
  .mp-row.mp-placeholder {
    color: var(--mp-color-text-muted);
    font-style: italic;
  }
  .mp-row.mp-drop-into {
    background: var(--mp-color-hover);
    box-shadow: inset 0 0 0 2px var(--mp-color-accent);
  }
  .mp-row.mp-drop-before {
    box-shadow: inset 0 2px 0 var(--mp-color-accent);
  }
  .mp-row.mp-drop-after {
    box-shadow: inset 0 -2px 0 var(--mp-color-accent);
  }
  .mp-twisty {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    inline-size: 16px;
    color: var(--mp-color-text-muted);
  }
  .mp-rename {
    flex: 1 1 auto;
    min-inline-size: 8em;
    font: inherit;
    color: var(--mp-color-text);
    background: var(--mp-color-background);
    border: 1px solid var(--mp-color-focus);
    border-radius: var(--mp-radius);
    padding-inline: var(--mp-space-1);
  }
  .mp-empty {
    padding: var(--mp-space-3);
    color: var(--mp-color-text-muted);
  }
`;
