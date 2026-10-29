import { Component, computed, input } from '@angular/core';
import { money, Order, orderTotal } from '@crm/model';

/** One bar of a chart. */
export interface Bar {
  readonly label: string;
  readonly value: number;
}

/** Order totals per month for the last `months` months, oldest first. */
export function revenueByMonth(
  orders: readonly Order[],
  months: number,
  today = new Date(),
): Bar[] {
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - months + 1 + i, 1);
    const key = `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {
      label: key,
      value: orders.filter((o) => o.date.startsWith(key)).reduce((s, o) => s + orderTotal(o), 0),
    };
  });
}

/**
 * An SVG bar chart without dependencies. It is an image labelled with a summary, followed by
 * the data as a table for assistive technology.
 */
@Component({
  selector: 'crm-bar-chart',
  template: `
    <figure>
      <figcaption>{{ title() }}</figcaption>
      <svg
        [attr.viewBox]="'0 0 ' + width + ' ' + (horizontal() ? bars().length * 22 : 160)"
        role="img"
        [attr.aria-label]="summary()"
      >
        @for (bar of geometry(); track bar.label) {
          <g>
            <rect [attr.x]="bar.x" [attr.y]="bar.y" [attr.width]="bar.w" [attr.height]="bar.h" />
            @if (horizontal()) {
              <text [attr.x]="4" [attr.y]="bar.y + 14">{{ bar.label }}</text>
            }
          </g>
        }
      </svg>
      <table class="cdk-visually-hidden">
        <caption>
          {{
            title()
          }}
        </caption>
        <tbody>
          @for (bar of bars(); track bar.label) {
            <tr>
              <th scope="row">{{ bar.label }}</th>
              <td>{{ format(bar.value) }}</td>
            </tr>
          }
        </tbody>
      </table>
    </figure>
  `,
  styles: `
    figure {
      margin: 0;
    }
    figcaption {
      margin-block-end: var(--mp-space-2);
      font-weight: 600;
    }
    svg {
      inline-size: 100%;
      max-block-size: 260px;
    }
    rect {
      fill: var(--mp-color-accent);
    }
    text {
      fill: var(--mp-color-text);
      font-size: 11px;
    }
  `,
})
export class BarChart {
  readonly title = input.required<string>();
  readonly bars = input.required<readonly Bar[]>();
  readonly horizontal = input(false);
  readonly currency = input(true);
  protected readonly width = 480;

  protected readonly geometry = computed(() => {
    const bars = this.bars();
    const max = Math.max(1, ...bars.map((b) => b.value));
    if (this.horizontal()) {
      return bars.map((b, i) => ({
        label: b.label,
        x: 160,
        y: i * 22 + 2,
        w: Math.max(1, Math.round((b.value / max) * (this.width - 170))),
        h: 18,
      }));
    }
    const step = this.width / Math.max(1, bars.length);
    return bars.map((b, i) => {
      const h = Math.max(1, Math.round((b.value / max) * 150));
      return {
        label: b.label,
        x: Math.round(i * step + 2),
        y: 158 - h,
        w: Math.max(2, Math.round(step - 4)),
        h,
      };
    });
  });

  protected readonly summary = computed(
    () =>
      `${this.title()}: ${this.bars()
        .map((b) => `${b.label} ${this.format(b.value)}`)
        .join(', ')}`,
  );

  protected format(value: number): string {
    return this.currency() ? money(value) : String(value);
  }
}
