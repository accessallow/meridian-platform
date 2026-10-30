/** Form styles shared by the built-in options panels. */
export const PANEL_STYLES = `
  :host {
    display: flex;
    flex-direction: column;
    gap: var(--mp-space-4);
  }
  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--mp-space-2);
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-block-end: var(--mp-space-2);
    font-weight: 600;
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--mp-space-3);
  }
  input[type='text'],
  input[type='number'],
  input[type='search'],
  select {
    min-block-size: var(--mp-control-height);
    padding-inline: var(--mp-space-2);
    font: inherit;
    color: inherit;
    background: var(--mp-color-background);
    border: 1px solid var(--mp-color-control-border);
    border-radius: var(--mp-radius);
  }
  .hint {
    color: var(--mp-color-text-muted);
    font-size: var(--mp-font-size-small);
  }
  .error {
    color: var(--mp-color-danger);
  }
`;
