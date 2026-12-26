import {
  afterRenderEffect,
  Component,
  computed,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  untracked,
} from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { MultiViewElementContext } from '@meridian/resources';
import {
  CommandLink,
  formatValue,
  MissionClock,
  MissionFocus,
  RunOutcome,
  TelemetrySource,
} from '@mc/model';
import { STEP_ICONS } from './flow-icons';
import { trafficOf } from './plant';
import { PlantMimic } from './plant-mimic';
import { describeStep, Step, StepKind } from './procedure';
import { ProcedureFile } from './procedure-file';
import { ProcedureRun, ProcedureRunner, StepState } from './procedure-runner';

/** How long control stays at a step at least, in milliseconds, so that the eye can follow it. */
const DWELL: Readonly<Record<StepKind, number>> = {
  note: 600,
  check: 1200,
  wait: 600,
  confirm: 600,
  send: 1800,
  verify: 1200,
};
const ENDS: Readonly<Record<RunOutcome, string>> = {
  running: 'Running',
  done: 'Finished',
  failed: 'Failed',
  stopped: 'Stopped',
};

/** Keeps an element in view. It looks again when the value changes; `null` leaves it where it is. */
@Directive({ selector: '[mcReveal]' })
export class Reveal {
  readonly mcReveal = input.required<string | null>();

  constructor() {
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    afterRenderEffect(() => {
      // jsdom has no layout, and so no scrolling.
      if (this.mcReveal() !== null && 'scrollIntoView' in element) {
        element.scrollIntoView({ block: 'nearest' });
      }
    });
  }
}

/** Where control is in a run: at a step, or behind the last one. */
function positionOf(run: ProcedureRun): number {
  const at = run.states().findIndex((s) => s !== 'done');
  return at < 0 ? run.steps.length : at;
}

/**
 * The Flow element of a procedure: its steps in a row through which control moves, beside a
 * diagram of what they act on. It follows the run a little behind, since many steps take no
 * time at all and nobody could see them.
 */
@Component({
  selector: 'mc-flow-element',
  imports: [PlantMimic, Reveal],
  templateUrl: './flow-element.html',
  styleUrl: './flow-element.css',
})
export class FlowElement {
  private readonly runner = inject(ProcedureRunner);
  private readonly focus = lookupSignal(MissionFocus);
  private readonly clock = lookupSignal(MissionClock);
  private readonly telemetry = lookupSignal(TelemetrySource);
  private readonly link = lookupSignal(CommandLink);
  protected readonly data = inject(MultiViewElementContext).dataObject as ProcedureFile;

  /** The last run of this file, unless its steps have changed since. */
  protected readonly run = computed(() => {
    const run = this.runner.run();
    if (run?.file !== this.data) return null;
    const now = this.data.procedure().steps;
    const same =
      now.length === run.steps.length &&
      now.every((s, i) => s.kind === run.steps[i]?.kind && s.argument === run.steps[i].argument);
    return same || run.outcome() === 'running' ? run : null;
  });
  protected readonly satellite = computed(
    () => this.run()?.satellite ?? this.focus()?.satellite() ?? null,
  );
  protected readonly paused = computed(() => this.clock()?.paused() ?? false);

  private readonly position = computed(() => {
    const run = this.run();
    return run ? positionOf(run) : 0;
  });
  /** Where the drawing shows control: it goes after {@link position}, one step at a time. */
  private readonly shown = linkedSignal({
    source: this.run,
    computation: (run) =>
      run && untracked(run.outcome) !== 'running' ? untracked(() => positionOf(run)) : 0,
  });
  private arrived = 0;

  protected readonly rows = computed(() => {
    const run = this.run();
    const steps = run?.steps ?? this.data.procedure().steps;
    const shown = this.shown();
    return steps.map((step, i) => {
      const state = run ? this.stateOf(run, i, shown) : 'todo';
      return {
        step,
        state,
        text: without(describeStep(step)),
        icon: STEP_ICONS[state === 'done' || state === 'failed' ? state : step.kind],
        // For those who do not see the icon.
        outcome: state === 'done' ? ', done' : state === 'failed' ? ', failed' : null,
        // A card grows when it has something to wait for.
        reveal: state === 'running' || state === 'failed' ? (this.waiting()?.text ?? '') : null,
        value: state === 'running' || state === 'failed' ? this.reading(step) : null,
      };
    });
  });

  /** What the current step waits for, and how much of the time is over. */
  protected readonly waiting = computed(() => {
    const run = this.run();
    if (!run || this.shown() !== this.position()) return null;
    const text = run.waiting();
    const period = run.period();
    if (text === null) return null;
    const time = this.clock()?.time() ?? 0;
    const left = period ? Math.max(0, period.until - time) : 0;
    const length = period ? Math.max(1, period.until - period.from) : 0;
    return {
      text,
      left: period ? countdown(left) : null,
      percent: period ? Math.min(100, (1 - left / length) * 100) : null,
    };
  });
  protected readonly deciding = computed(
    () => this.shown() === this.position() && (this.run()?.deciding() ?? false),
  );
  protected readonly current = computed(
    () => this.rows().find((r) => r.state === 'running' || r.state === 'failed') ?? null,
  );
  protected readonly traffic = computed(() => {
    const row = this.current();
    const id = this.satellite()?.id;
    const contact = id !== undefined && this.link()?.contact(id) != null;
    return row ? trafficOf(row.step, contact) : null;
  });

  protected readonly status = computed(() => {
    const run = this.run();
    const name = this.satellite()?.name;
    if (!run) return name ? `Ready to run on ${name}` : 'Select a satellite to run it on';
    const outcome = run.outcome();
    if (outcome !== 'running') return `${ENDS[outcome]} on ${run.satellite.name}`;
    const step = Math.min(this.position() + 1, run.steps.length);
    return `Running on ${run.satellite.name}: step ${String(step)} of ${String(run.steps.length)}`;
  });

  constructor() {
    // Before the effect below, which counts from this moment.
    effect(() => {
      if (this.run()) this.arrived = performance.now();
    });
    effect((onCleanup) => {
      const run = this.run();
      const shown = this.shown();
      if (!run || shown >= this.position()) return;
      const dwell = DWELL[run.steps[shown]?.kind ?? 'note'];
      const timer = setTimeout(
        () => {
          this.arrived = performance.now();
          this.shown.set(shown + 1);
        },
        Math.max(0, dwell - (performance.now() - this.arrived)),
      );
      onCleanup(() => {
        clearTimeout(timer);
      });
    });
  }

  private stateOf(run: ProcedureRun, index: number, shown: number): StepState {
    if (index !== shown) return index < shown ? 'done' : 'todo';
    return shown === this.position() ? (run.states()[index] ?? 'todo') : 'running';
  }

  /** The value that a step compares, as it is now. */
  private reading({ action }: Step): string | null {
    if (action?.kind !== 'check' && action?.kind !== 'verify') return null;
    const satellite = this.satellite();
    const { point } = action.comparison;
    const value = satellite ? this.telemetry()?.value(satellite.id, point.id) : undefined;
    return `${point.name}: ${formatValue(point, value ?? NaN)}`;
  }
}

/** Mission time left, as `T−04:05`. */
function countdown(milliseconds: number): string {
  const seconds = Math.ceil(milliseconds / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `T−${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

/** The sentence of a step without what its kind says already: “Check that it is on” is “It is on”. */
function without(sentence: string): string {
  const rest = sentence.replace(/^(Check that|Verify that|Wait for|Send) /, '');
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}
