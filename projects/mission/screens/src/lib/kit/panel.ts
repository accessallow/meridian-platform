import { Component, input } from '@angular/core';
import { Tone, TONES } from './tones';

/** A part of an operating screen: a heading, a short note at its right, and the content. */
@Component({
  selector: 'mc-panel',
  template: `
    <section [attr.aria-label]="heading()">
      <header>
        <h3>{{ heading() }}</h3>
        <span class="note" [class]="tone()">{{ note() }}</span>
      </header>
      <div class="content"><ng-content /></div>
    </section>
  `,
  styles: `
    ${TONES}
    :host {
      display: block;
      min-inline-size: 0;
    }
    section {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      box-sizing: border-box;
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: 10px;
    }
    header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--mp-space-3);
      padding: 6px 12px;
      border-block-end: 1px solid var(--mp-color-border);
    }
    h3 {
      margin: 0;
      font-size: 1em;
      font-weight: 600;
    }
    .note {
      color: var(--tone);
      font-size: var(--mp-font-size-small);
      font-variant-numeric: tabular-nums;
      text-align: end;
    }
    .content {
      flex: 1;
      min-block-size: 0;
      padding: 8px 12px;
    }
  `,
})
export class Panel {
  readonly heading = input.required<string>();
  readonly note = input('');
  readonly tone = input<Tone>('muted');
}
