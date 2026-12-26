import { Component, computed, ElementRef, input, output, viewChildren } from '@angular/core';
import { formatMissionTime, GroundStation, Pass, PassPlan } from '@mc/model';
import { durationOf, planState } from './pass-node';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** How much of the past stays visible before the line that marks now. */
const PAST = 10 * MINUTE;
/** What the timeline spans. */
const SPAN = 4 * HOUR;
/** The time that the least width of a bar stands for, on a narrow screen. */
const LEAST = 12 * MINUTE;

interface Bar {
  readonly pass: Pass;
  readonly left: string;
  readonly width: string;
  readonly booked: boolean;
  readonly blocked: boolean;
  /** Passes that overlap go under each other. */
  readonly lane: number;
  /** The satellite in a few letters: a bar is often narrower than its name. */
  readonly short: string;
  readonly label: string;
}

const percent = (part: number) => `${(part * 100).toFixed(3)}%`;
const clock = (time: number) => formatMissionTime(time).slice(11, 16);

/**
 * The passes of the next four hours, with a row for each ground station. The bars are buttons in
 * one tab stop: left and right go through a station's passes, up and down to another station.
 */
@Component({
  selector: 'mc-pass-timeline',
  template: `
    <div class="chart" role="group" aria-label="Passes by ground station">
      <div class="axis" aria-hidden="true">
        @for (hour of hours(); track hour.time) {
          <span class="hour" [style.left]="hour.left">{{ hour.label }}</span>
        }
      </div>
      @for (row of rows(); track row.station.id; let r = $index) {
        <span class="station" [id]="'mc-pass-row-' + row.station.id">{{ row.station.name }}</span>
        <div
          class="row"
          role="group"
          [style.--lanes]="row.lanes"
          [attr.aria-labelledby]="'mc-pass-row-' + row.station.id"
        >
          @for (hour of hours(); track hour.time) {
            <span class="line" [style.left]="hour.left"></span>
          }
          @for (bar of row.bars; track bar.pass.id; let b = $index) {
            <button
              #bar
              type="button"
              class="bar"
              [class.booked]="bar.booked"
              [class.blocked]="bar.blocked"
              [attr.aria-pressed]="bar.pass.id === selected()"
              [attr.aria-label]="bar.label"
              [title]="bar.label"
              [attr.tabindex]="bar.pass.id === tabStop() ? 0 : -1"
              [attr.data-pass]="bar.pass.id"
              [style.left]="bar.left"
              [style.width]="bar.width"
              [style.--lane]="bar.lane"
              (click)="choose.emit(bar.pass.id)"
              (keydown)="move($event, r, b)"
            >
              {{ bar.short }}
            </button>
          }
          <span class="now" [style.left]="nowAt"></span>
        </div>
      }
    </div>
  `,
  styleUrl: './pass-timeline.css',
})
export class PassTimeline {
  readonly passes = input.required<readonly Pass[]>();
  readonly stations = input.required<readonly GroundStation[]>();
  readonly plan = input.required<PassPlan>();
  /** Mission time. */
  readonly now = input.required<number>();
  /** The id of the selected pass. */
  readonly selected = input<string | null>(null);
  /** The id of a pass the user chose. */
  readonly choose = output<string>();
  private readonly buttons = viewChildren<string, ElementRef<HTMLButtonElement>>('bar', {
    read: ElementRef,
  });
  protected readonly nowAt = percent(PAST / SPAN);

  private readonly from = computed(() => this.now() - PAST);

  protected readonly hours = computed(() => {
    const from = this.from();
    const first = Math.ceil(from / HOUR) * HOUR;
    return Array.from({ length: SPAN / HOUR }, (_, i) => first + i * HOUR).map((time) => ({
      time,
      left: percent((time - from) / SPAN),
      label: clock(time),
    }));
  });

  protected readonly rows = computed(() => {
    const [from, plan] = [this.from(), this.plan()];
    const shown = this.passes().filter((p) => p.start < from + SPAN);
    return this.stations().map((station) => {
      /** When each lane is free again. */
      const lanes: number[] = [];
      const bars = shown
        .filter((p) => p.station.id === station.id)
        .map((pass) => {
          const free = lanes.findIndex((end) => end <= pass.start);
          const lane = free < 0 ? lanes.length : free;
          // A bar has a least width, so that it can be hit: leave it that much room.
          lanes[lane] = Math.max(pass.end, pass.start + LEAST);
          return barOf(pass, plan, from, lane);
        });
      return { station, bars, lanes: Math.max(1, lanes.length) };
    });
  });

  /** The one bar that Tab reaches: the selected one, else the first. */
  protected readonly tabStop = computed(() => {
    const bars = this.rows().flatMap((r) => r.bars);
    const selected = this.selected();
    return (bars.find((b) => b.pass.id === selected) ?? bars[0])?.pass.id ?? null;
  });

  protected move(event: KeyboardEvent, row: number, index: number): void {
    const rows = this.rows();
    const here = rows[row]?.bars[index];
    if (!here) return;
    const targets: Readonly<Record<string, () => Bar | undefined>> = {
      ArrowLeft: () => rows[row]?.bars[index - 1],
      ArrowRight: () => rows[row]?.bars[index + 1],
      Home: () => rows[row]?.bars[0],
      End: () => rows[row]?.bars.at(-1),
      ArrowUp: () => nearest(rows.slice(0, row).reverse(), here),
      ArrowDown: () => nearest(rows.slice(row + 1), here),
    };
    const target = targets[event.key]?.();
    if (!target) return;
    event.preventDefault();
    this.choose.emit(target.pass.id);
    this.buttons()
      .find((b) => b.nativeElement.dataset['pass'] === target.pass.id)
      ?.nativeElement.focus();
  }
}

function barOf(pass: Pass, plan: PassPlan, from: number, lane: number): Bar {
  const start = Math.max(pass.start, from);
  const end = Math.min(pass.end, from + SPAN);
  const short = pass.satellite.name.replace(/^(\w)\w*\s*/, '$1');
  return {
    pass,
    left: percent((start - from) / SPAN),
    width: percent((end - start) / SPAN),
    booked: plan.bookingOf(pass) !== null,
    blocked: plan.conflictOf(pass) !== null,
    lane,
    short,
    // The name starts with what the bar shows, so that speech control finds it by that.
    label: [
      short,
      `${pass.satellite.name} over ${pass.station.name}`,
      `${clock(pass.start)} to ${clock(pass.end)}`,
      durationOf(pass),
      `up to ${pass.maxElevation.toFixed(0)}°`,
      planState(plan, pass),
    ].join(', '),
  };
}

/** The bar closest in time in the first of `rows` that has any. */
function nearest(rows: readonly { readonly bars: readonly Bar[] }[], here: Bar): Bar | undefined {
  const bars = rows.find((r) => r.bars.length > 0)?.bars ?? [];
  const distance = (bar: Bar) => Math.abs(bar.pass.peak - here.pass.peak);
  return [...bars].sort((a, b) => distance(a) - distance(b))[0];
}
