import { Component, input } from '@angular/core';
import { Tone, TONES } from './tones';

/** A value with its name, and where it stands between its limits. */
export interface Reading {
  readonly name: string;
  readonly value: string;
  readonly tone?: Tone;
  /** 0 at the low limit, 1 at the high one. */
  readonly at?: number;
}

/** Values in rows, each with a scale that shows how far its limits are. */
@Component({
  selector: 'mc-readings',
  template: `
    <dl>
      @for (reading of readings(); track reading.name) {
        <div>
          <dt>{{ reading.name }}</dt>
          <dd [class]="reading.tone ?? 'plain'">
            {{ reading.value }}
            @if (reading.at !== undefined) {
              <span class="scale" [class]="reading.tone ?? 'plain'" aria-hidden="true"
                ><span [style.inset-inline-start.%]="clamp(reading.at) * 100"></span
              ></span>
            }
          </dd>
        </div>
      }
    </dl>
  `,
  styles: `
    ${TONES}
    dl {
      margin: 0;
    }
    div {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--mp-space-3);
      padding: 2px 6px;
      margin-inline: -6px;
      border-radius: 4px;
    }
    div:nth-child(odd) {
      background: color-mix(in srgb, var(--mp-color-text) 4%, transparent);
    }
    dt {
      overflow: hidden;
      color: var(--mp-color-text-muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    dd {
      display: grid;
      grid-template-columns: auto 52px;
      align-items: center;
      gap: var(--mp-space-3);
      margin: 0;
      color: var(--tone);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .scale {
      position: relative;
      block-size: 5px;
      background: linear-gradient(
        to right,
        color-mix(in srgb, var(--mp-color-danger) 60%, transparent) 12%,
        var(--mp-color-border) 12% 88%,
        color-mix(in srgb, var(--mp-color-danger) 60%, transparent) 88%
      );
      border-radius: 3px;
    }
    .scale > span {
      position: absolute;
      inset-block: -3px;
      inline-size: 3px;
      margin-inline-start: -1.5px;
      background: var(--tone);
      border-radius: 2px;
    }
  `,
})
export class Readings {
  readonly readings = input.required<readonly Reading[]>();
  protected readonly clamp = (value: number) => Math.max(0, Math.min(1, value));
}
