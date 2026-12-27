import { Component, computed, inject, input } from '@angular/core';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import { MissionClock, PassPlan, Satellite } from '@mc/model';
import { timeTicks } from './line-chart';
import { clockTime } from './mission-data';
import { Panel } from './panel';

const HOURS = 4;
const SPAN = HOURS * 3600_000;
const TICK = 30 * 60_000;

/** The contacts of a satellite in the next hours, a row for each station. */
@Component({
  selector: 'mc-contacts-panel',
  imports: [Panel],
  template: `
    <mc-panel heading="Contacts of the next four hours" [note]="satellite().name">
      <div class="rows">
        @for (row of rows(); track row.station) {
          <div class="row">
            <span>{{ row.station }}</span>
            <span class="track">
              @for (pass of row.passes; track pass.id) {
                <span
                  class="pass"
                  [class.now]="pass.now"
                  [class.booked]="pass.booked"
                  [style.inset-inline-start.%]="pass.from"
                  [style.inline-size.%]="pass.width"
                  role="img"
                  [attr.aria-label]="pass.label"
                  [title]="pass.label"
                ></span>
              }
            </span>
          </div>
        } @empty {
          <p>No contact in this time.</p>
        }
        <div class="row" aria-hidden="true">
          <span></span>
          <span class="track ticks">
            @for (tick of ticks(); track tick.at) {
              <span [style.inset-inline-start.%]="tick.at">{{ tick.text }}</span>
            }
          </span>
        </div>
      </div>
    </mc-panel>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    mc-panel {
      block-size: 100%;
    }
    .row {
      display: grid;
      grid-template-columns: 96px minmax(0, 1fr);
      align-items: center;
      block-size: 24px;
    }
    .track {
      position: relative;
      block-size: 100%;
      border-block-end: 1px solid var(--mp-color-border);
    }
    .pass {
      position: absolute;
      inset-block: 4px;
      min-inline-size: 4px;
      background: var(--mp-color-text-muted);
      border-radius: 4px;
      opacity: 0.55;
    }
    .pass.booked {
      background: var(--mp-color-flow-telemetry, var(--mp-color-accent));
      opacity: 1;
    }
    .pass.now {
      background: var(--mp-color-accent);
      opacity: 1;
    }
    .ticks {
      margin-inline-end: 24px;
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
      border: 0;
    }
    .ticks > span {
      position: absolute;
      inset-block-start: 4px;
      transform: translateX(-50%);
    }
    p {
      margin: 0;
    }
  `,
})
export class ContactsPanel {
  readonly satellite = input.required<Satellite>();
  private readonly plan = lookupSignal(PassPlan, inject(DefaultLookup));
  private readonly clock = lookupSignal(MissionClock, inject(DefaultLookup));
  /** It moves on every ten seconds. */
  private readonly from = computed(() => Math.floor((this.clock()?.time() ?? 0) / 10_000) * 10_000);

  protected readonly rows = computed(() => {
    const [plan, from, { id }] = [this.plan(), this.from(), this.satellite()];
    const rows = new Map<
      string,
      { id: string; from: number; width: number; now: boolean; booked: boolean; label: string }[]
    >();
    for (const pass of plan?.upcoming() ?? []) {
      if (pass.satellite.id !== id || pass.start > from + SPAN || pass.end < from) continue;
      const start = Math.max(0, pass.start - from) / SPAN;
      const booked = plan?.bookingOf(pass) != null;
      const now = pass.start <= from;
      const row = rows.get(pass.station.name) ?? [];
      row.push({
        id: pass.id,
        from: start * 100,
        width: Math.min(1 - start, (pass.end - from) / SPAN - start) * 100,
        now,
        booked,
        label: `${pass.station.name}, ${clockTime(pass.start)} to ${clockTime(pass.end)}${now ? ', now' : ''}${booked ? ', booked' : ''}`,
      });
      rows.set(pass.station.name, row);
    }
    return [...rows].map(([station, passes]) => ({ station, passes }));
  });
  protected readonly ticks = computed(() => {
    const from = this.from();
    return timeTicks([from, from + SPAN], TICK).map(({ at, text }) => ({
      text,
      at: ((at - from) / SPAN) * 100,
    }));
  });
}
