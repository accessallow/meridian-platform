import { Component, computed, input, output, signal } from '@angular/core';
import { money } from '@crm/model';
import { axisTicks, Bar, compact } from './sales';

const WIDTH = 480;
const HEIGHT = 200;
const LEFT = 56;
const RIGHT = 8;
const TOP = 10;
const BOTTOM = 24;
const ROW = 24;
const LABEL_WIDTH = 150;
const VALUE_WIDTH = 76;

let charts = 0;

/**
 * An SVG bar chart without dependencies: vertical with an axis, or horizontal with labels and
 * values. Hovering or focusing a bar shows its value. When `interactive`, bars are buttons
 * (click, Enter or Space) that emit `selected`. The data also follows as a table for assistive
 * technology.
 */
@Component({
  selector: 'crm-bar-chart',
  template: `
    <figure>
      <figcaption>{{ title() }}</figcaption>
      <div class="plot">
        <svg
          [attr.viewBox]="'0 0 ' + width + ' ' + height()"
          [attr.role]="interactive() ? 'group' : 'img'"
          [attr.aria-label]="interactive() ? title() : summary()"
          (mouseleave)="active.set(null)"
        >
          @if (horizontal()) {
            <defs>
              <clipPath [attr.id]="clipId">
                <rect x="0" y="0" [attr.width]="labelWidth - 6" [attr.height]="height()" />
              </clipPath>
            </defs>
          } @else {
            <g aria-hidden="true">
              @for (tick of axis(); track tick.value) {
                <line
                  class="grid"
                  [attr.x1]="left"
                  [attr.x2]="width - right"
                  [attr.y1]="tick.y"
                  [attr.y2]="tick.y"
                />
                <text class="axis" [attr.x]="left - 6" [attr.y]="tick.y + 4" text-anchor="end">
                  {{ tick.label }}
                </text>
              }
              @for (bar of geometry(); track bar.index) {
                @if (bar.tick) {
                  <text
                    class="axis"
                    [attr.x]="bar.x + bar.w / 2"
                    [attr.y]="height() - 8"
                    text-anchor="middle"
                  >
                    {{ bar.tick }}
                  </text>
                }
              }
            </g>
          }
          @for (bar of geometry(); track bar.index) {
            <g
              class="bar"
              [class.active]="active() === bar.index"
              [class.interactive]="interactive()"
              [attr.tabindex]="interactive() ? 0 : null"
              [attr.role]="interactive() ? 'button' : null"
              [attr.aria-label]="interactive() ? bar.label + ' ' + bar.text : null"
              (mouseenter)="active.set(bar.index)"
              (focus)="active.set(bar.index)"
              (blur)="active.set(null)"
              (click)="choose(bar.index)"
              (keydown)="key($event, bar.index)"
            >
              <rect
                class="hit"
                [attr.x]="bar.hx"
                [attr.y]="bar.hy"
                [attr.width]="bar.hw"
                [attr.height]="bar.hh"
              />
              <rect
                class="value"
                [attr.x]="bar.x"
                [attr.y]="bar.y"
                [attr.width]="bar.w"
                [attr.height]="bar.h"
              />
              @if (horizontal()) {
                <text
                  class="label"
                  x="0"
                  [attr.y]="bar.y + 13"
                  [attr.clip-path]="'url(#' + clipId + ')'"
                >
                  {{ bar.label }}
                </text>
                <text class="amount" [attr.x]="bar.x + bar.w + 6" [attr.y]="bar.y + 13">
                  {{ bar.text }}
                </text>
              }
            </g>
          }
        </svg>
        @if (tooltip(); as tip) {
          <div
            class="tooltip"
            [class.below]="tip.below"
            aria-hidden="true"
            [style.left.%]="tip.left"
            [style.top.%]="tip.top"
          >
            <strong>{{ tip.label }}</strong> {{ tip.text }}
          </div>
        }
      </div>
      <table class="cdk-visually-hidden">
        <caption>
          {{
            title()
          }}
        </caption>
        <tbody>
          @for (bar of bars(); track $index) {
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
    .plot {
      position: relative;
    }
    svg {
      display: block;
      inline-size: 100%;
      max-block-size: 280px;
      overflow: visible;
    }
    .grid {
      stroke: var(--mp-color-border);
    }
    text {
      fill: var(--mp-color-text);
      font-size: 11px;
    }
    .axis {
      fill: var(--mp-color-text-muted);
    }
    .hit {
      fill: transparent;
    }
    .value {
      fill: var(--mp-color-accent);
    }
    .bar.active .hit {
      fill: var(--mp-color-hover);
    }
    .bar.interactive {
      cursor: pointer;
      outline: none;
    }
    .bar:focus-visible .value {
      stroke: var(--mp-color-focus);
      stroke-width: 2px;
    }
    .tooltip {
      position: absolute;
      transform: translate(-50%, calc(-100% - 6px));
      padding: var(--mp-space-2) var(--mp-space-3);
      white-space: nowrap;
      pointer-events: none;
      font-size: var(--mp-font-size-small);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
      box-shadow: var(--mp-shadow-popup);
    }
    .tooltip.below {
      transform: translate(-50%, 26px);
    }
  `,
})
export class BarChart {
  readonly title = input.required<string>();
  readonly bars = input.required<readonly Bar[]>();
  readonly horizontal = input(false);
  readonly currency = input(true);
  /** Whether bars are buttons that emit `selected`. */
  readonly interactive = input(false);
  /** The bar the user clicked or pressed Enter or Space on. */
  readonly selected = output<Bar>();

  protected readonly width = WIDTH;
  protected readonly left = LEFT;
  protected readonly right = RIGHT;
  protected readonly labelWidth = LABEL_WIDTH;
  /** Keeps long labels out of the bars. */
  protected readonly clipId = `crm-chart-labels-${String(++charts)}`;
  /** The index of the bar under the pointer or with focus. */
  protected readonly active = signal<number | null>(null);

  protected readonly height = computed(() =>
    this.horizontal() ? Math.max(1, this.bars().length) * ROW + 4 : HEIGHT,
  );

  private readonly ticks = computed(() =>
    axisTicks(Math.max(0, ...this.bars().map((b) => b.value))),
  );

  protected readonly axis = computed(() => {
    const ticks = this.ticks();
    const top = Math.max(1, ticks[ticks.length - 1] ?? 0);
    const plot = HEIGHT - TOP - BOTTOM;
    return ticks.map((value) => ({
      value,
      y: TOP + plot - (value / top) * plot,
      label: compact(value, this.currency()),
    }));
  });

  protected readonly geometry = computed(() => {
    const bars = this.bars();
    if (this.horizontal()) {
      const max = Math.max(1, ...bars.map((b) => b.value));
      const room = WIDTH - LABEL_WIDTH - VALUE_WIDTH;
      return bars.map((b, i) => ({
        ...this.texts(b, i),
        x: LABEL_WIDTH,
        y: i * ROW + 3,
        w: Math.max(1, Math.round((b.value / max) * room)),
        h: ROW - 6,
        hx: 0,
        hy: i * ROW + 1,
        hw: WIDTH,
        hh: ROW - 2,
        tick: undefined,
      }));
    }
    const ticks = this.ticks();
    const top = Math.max(1, ticks[ticks.length - 1] ?? 0);
    const plot = HEIGHT - TOP - BOTTOM;
    const step = (WIDTH - LEFT - RIGHT) / Math.max(1, bars.length);
    const gap = Math.min(4, step * 0.15);
    const every = Math.ceil(bars.length / 12);
    return bars.map((b, i) => {
      const h = Math.max(b.value > 0 ? 1 : 0, (b.value / top) * plot);
      return {
        ...this.texts(b, i),
        x: LEFT + i * step + gap,
        y: TOP + plot - h,
        w: Math.max(1, step - 2 * gap),
        h,
        hx: LEFT + i * step,
        hy: TOP,
        hw: step,
        hh: plot,
        tick: i % every === 0 ? (b.tick ?? b.label) : undefined,
      };
    });
  });

  /** Where the value of the active bar shows, in percent of the chart. */
  protected readonly tooltip = computed(() => {
    const index = this.active();
    const bar = index === null ? undefined : this.geometry()[index];
    if (!bar) return null;
    const x = this.horizontal() ? bar.x + bar.w : bar.x + bar.w / 2;
    const top = (bar.y / this.height()) * 100;
    return {
      label: bar.label,
      text: bar.text,
      left: Math.min(85, Math.max(15, (x / WIDTH) * 100)),
      top,
      below: top < 25,
    };
  });

  protected readonly summary = computed(
    () =>
      `${this.title()}: ${this.bars()
        .map((b) => `${b.label} ${this.format(b.value)}`)
        .join(', ')}`,
  );

  protected format(value: number): string {
    return this.currency() ? money(value) : value.toLocaleString('en');
  }

  protected choose(index: number): void {
    const bar = this.bars()[index];
    if (this.interactive() && bar) this.selected.emit(bar);
  }

  protected key(event: KeyboardEvent, index: number): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.choose(index);
  }

  private texts(bar: Bar, index: number) {
    return {
      index,
      label: bar.label,
      text: this.format(bar.value),
    };
  }
}
