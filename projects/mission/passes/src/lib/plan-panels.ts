import {
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  WritableSignal,
} from '@angular/core';
import { WizardPanelContext } from '@meridian/dialogs';
import { activityName, formatMissionTime, Pass, PassActivity } from '@mc/model';
import { durationOf, planState } from './pass-node';
import type { PlanDraft, PlanSource } from './plan-types';

const HOUR = 3600_000;
const PERIODS = [6, 12, 24, 72] as const;
const ACTIVITIES: readonly { readonly id: PassActivity; readonly text: string }[] = [
  { id: 'commanding', text: 'Send commands and run procedures.' },
  { id: 'downlink', text: 'Bring recorded data down.' },
  { id: 'tracking', text: 'Measure the orbit.' },
];

const STYLES = `
  :host { display: grid; grid-template-columns: max-content minmax(0, 300px); align-items: center; gap: var(--mp-space-3) var(--mp-space-4); }
  select {
    min-block-size: var(--mp-control-height); padding-inline: var(--mp-space-2); font: inherit; color: inherit;
    background: var(--mp-color-background); border: 1px solid var(--mp-color-control-border); border-radius: var(--mp-radius);
  }
  fieldset { grid-column: 1 / -1; display: flex; flex-direction: column; gap: var(--mp-space-2); margin: 0; padding: 0; border: 0; }
  legend { margin-block-end: var(--mp-space-2); }
  .muted { color: var(--mp-color-text-muted); }
  .wide { grid-column: 1 / -1; margin: 0; }
`;

const clock = (time: number) => formatMissionTime(time).slice(5, 16);

/** Step 1: which satellite, over which station, and how far ahead to look. */
@Component({
  selector: 'mc-plan-target',
  template: `
    <label for="mc-plan-satellite">Satellite:</label>
    <select id="mc-plan-satellite" (change)="setSatellite($event)">
      @for (satellite of source().satellites; track satellite.id) {
        <option [value]="satellite.id" [selected]="satellite.id === draft()().satellite.id">
          {{ satellite.name }}
        </option>
      }
    </select>
    <label for="mc-plan-station">Ground station:</label>
    <select id="mc-plan-station" (change)="setStation($event)">
      <option value="" [selected]="!draft()().station">Any station</option>
      @for (station of source().stations; track station.id) {
        <option [value]="station.id" [selected]="station.id === draft()().station?.id">
          {{ station.name }}
        </option>
      }
    </select>
    <label for="mc-plan-hours">Look ahead:</label>
    <select id="mc-plan-hours" (change)="setHours($event)">
      @for (hours of periods; track hours) {
        <option [value]="hours" [selected]="hours === draft()().hours">{{ hours }} hours</option>
      }
    </select>
  `,
  styles: STYLES,
})
export class TargetPanel {
  readonly draft = input.required<WritableSignal<PlanDraft>>();
  readonly source = input.required<PlanSource>();
  protected readonly periods = PERIODS;

  protected setSatellite(event: Event): void {
    const satellite = this.source().satellites.find((s) => s.id === valueOf(event));
    if (satellite) this.draft().update((d) => ({ ...d, satellite, pass: null }));
  }

  protected setStation(event: Event): void {
    const station = this.source().stations.find((s) => s.id === valueOf(event)) ?? null;
    this.draft().update((d) => ({ ...d, station, pass: null }));
  }

  protected setHours(event: Event): void {
    this.draft().update((d) => ({ ...d, hours: Number(valueOf(event)), pass: null }));
  }
}

/** Step 2: the passes found. The search shows how far it is, and stops when the user goes back. */
@Component({
  selector: 'mc-plan-search',
  template: `
    @if (done() < 1) {
      <label class="wide" for="mc-plan-progress">Looking for passes…</label>
      <progress class="wide" id="mc-plan-progress" [value]="done()"></progress>
    } @else {
      <div class="wide list">
        <fieldset>
          <legend>
            {{ draft()().satellite.name }}, {{ passes().length }}
            {{ passes().length === 1 ? 'pass' : 'passes' }}
          </legend>
          @for (pass of passes(); track pass.id) {
            <label>
              <input
                type="radio"
                name="mc-plan-pass"
                [value]="pass.id"
                [checked]="pass.id === draft()().pass?.id"
                (change)="choose(pass)"
              />
              {{ describe(pass) }}
              <span class="muted">{{ state(pass) }}</span>
            </label>
          } @empty {
            <p class="muted">There are none in this period. Go back and look further ahead.</p>
          }
        </fieldset>
      </div>
    }
  `,
  styles: [
    STYLES,
    `
      .list {
        max-block-size: 260px;
        overflow: auto;
      }
      progress {
        inline-size: 100%;
        accent-color: var(--mp-color-accent);
      }
    `,
  ],
})
export class SearchPanel implements OnInit, OnDestroy {
  readonly draft = input.required<WritableSignal<PlanDraft>>();
  readonly source = input.required<PlanSource>();
  private readonly context = inject(WizardPanelContext);
  private readonly search = new AbortController();
  /** The part of the search that is done, 0 to 1. */
  protected readonly done = signal(0);
  protected readonly passes = signal<readonly Pass[]>([]);

  ngOnInit(): void {
    const { plan, stations, from } = this.source();
    const { satellite, station, hours } = this.draft()();
    void plan
      .find([satellite], station ? [station] : stations, from, from + hours * HOUR, {
        signal: this.search.signal,
        report: (done) => {
          this.done.set(Math.min(done, 0.99));
        },
      })
      .then((passes) => {
        this.passes.set(passes);
        this.done.set(1);
      })
      .catch((error: unknown) => {
        if (!this.search.signal.aborted) this.context.warning.set(String(error));
      });
  }

  ngOnDestroy(): void {
    this.search.abort();
  }

  protected choose(pass: Pass): void {
    this.draft().update((d) => ({ ...d, pass }));
  }

  protected describe(pass: Pass): string {
    return `${clock(pass.start)} · ${pass.station.name} · ${durationOf(pass)} · up to ${pass.maxElevation.toFixed(0)}°`;
  }

  protected state(pass: Pass): string {
    return planState(this.source().plan, pass);
  }
}

/** The last step: what the pass is for. */
@Component({
  selector: 'mc-plan-activity',
  template: `
    @if (summary(); as text) {
      <p class="wide">{{ text }}</p>
    }
    <fieldset>
      <legend>What is the pass for?</legend>
      @for (activity of activities; track activity.id) {
        <label>
          <input
            type="radio"
            name="mc-plan-activity"
            [value]="activity.id"
            [checked]="activity.id === draft()().activity"
            (change)="choose(activity.id)"
          />
          {{ nameOf(activity.id) }}
          <span class="muted">{{ activity.text }}</span>
        </label>
      }
    </fieldset>
  `,
  styles: STYLES,
})
export class ActivityPanel {
  readonly draft = input.required<WritableSignal<PlanDraft>>();
  readonly source = input.required<PlanSource>();
  protected readonly activities = ACTIVITIES;
  protected readonly nameOf = activityName;
  protected readonly summary = computed(() => {
    const { pass } = this.draft()();
    return pass
      ? `${pass.satellite.name} over ${pass.station.name}, ${clock(pass.start)} UTC, for ${durationOf(pass)}`
      : '';
  });

  protected choose(activity: PassActivity): void {
    this.draft().update((d) => ({ ...d, activity }));
  }
}

function valueOf(event: Event): string {
  return (event.target as HTMLSelectElement).value;
}
