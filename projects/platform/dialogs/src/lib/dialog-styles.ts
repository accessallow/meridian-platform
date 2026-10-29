/** The chrome shared by message dialogs, custom dialogs and wizards. */
export const DIALOG_STYLES = `
  :host {
    display: flex;
    flex-direction: column;
    max-block-size: 85vh;
    min-inline-size: min(360px, 90vw);
    font-family: var(--mp-font-family);
    font-size: var(--mp-font-size);
    line-height: var(--mp-line-height);
    color: var(--mp-color-text);
    background: var(--mp-color-surface);
    border: 1px solid var(--mp-color-border);
    border-radius: var(--mp-radius);
    box-shadow: var(--mp-shadow-popup);
  }
  .mp-dialog-header {
    display: flex;
    align-items: center;
    gap: var(--mp-space-3);
    padding: var(--mp-space-3) var(--mp-space-4);
    background: var(--mp-color-chrome);
    border-block-end: 1px solid var(--mp-color-border);
  }
  .mp-dialog-header h2 {
    margin: 0;
    font-size: inherit;
    font-weight: 600;
  }
  .mp-dialog-body {
    flex: 1;
    min-block-size: 0;
    overflow: auto;
    padding: var(--mp-space-4);
  }
  .mp-dialog-line {
    display: flex;
    align-items: center;
    gap: var(--mp-space-2);
    min-block-size: calc(var(--mp-font-size) * var(--mp-line-height));
    padding: var(--mp-space-2) var(--mp-space-4) 0;
  }
  .mp-dialog-line.error {
    color: var(--mp-color-danger);
  }
  .mp-dialog-line.warning {
    color: var(--mp-color-warning);
  }
  .mp-dialog-buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--mp-space-3);
    padding: var(--mp-space-3) var(--mp-space-4) var(--mp-space-4);
  }
  .mp-dialog-buttons button {
    min-inline-size: 76px;
  }
  .mp-dialog-buttons .spacer {
    flex: 1;
  }
  .type-icon.info,
  .type-icon.question {
    color: var(--mp-color-accent);
  }
  .type-icon.warning {
    color: var(--mp-color-warning);
  }
  .type-icon.error {
    color: var(--mp-color-danger);
  }
`;
