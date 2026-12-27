import { Component, inject, input } from '@angular/core';
import { ProcedureRun, ProcedureRunner } from './procedure-runner';

/** The question that a run asks while others are under way too, with Go and No-go. */
@Component({
  selector: 'mc-decision',
  template: `
    @if (run()?.question(); as question) {
      <div class="question" role="group" [attr.aria-label]="'Go / no-go for ' + name()">
        <p>
          <strong>{{ name() }}:</strong> {{ question }}
        </p>
        <button type="button" class="go" (click)="answer(true)">Go</button>
        <button type="button" (click)="answer(false)">No-go</button>
      </div>
    }
  `,
  styles: `
    .question {
      --operator: var(--mp-color-flow-operator, var(--mp-color-accent));
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--mp-space-2);
      padding: var(--mp-space-2) var(--mp-space-4);
      background: color-mix(in srgb, var(--operator) 12%, var(--mp-color-surface));
      border-block: 1px solid var(--operator);
    }
    p {
      margin: 0;
      margin-inline-end: var(--mp-space-3);
    }
    button {
      min-block-size: 28px;
      padding-inline: 16px;
      color: var(--mp-color-text);
      font: inherit;
      font-weight: 600;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: 14px;
      cursor: pointer;
    }
    button:hover {
      background: var(--mp-color-hover);
    }
    button:focus-visible {
      outline: 2px solid var(--mp-color-focus);
      outline-offset: 2px;
    }
    .go {
      color: var(--mp-color-surface);
      background: var(--operator);
      border-color: var(--operator);
    }
    .go:hover {
      background: color-mix(in srgb, var(--mp-color-text) 18%, var(--operator));
    }
  `,
})
export class Decision {
  private readonly runner = inject(ProcedureRunner);
  readonly run = input.required<ProcedureRun | null>();

  protected name(): string {
    return this.run()?.satellite.name ?? '';
  }

  protected answer(go: boolean): void {
    const run = this.run();
    if (run) this.runner.answer(run, go);
  }
}
