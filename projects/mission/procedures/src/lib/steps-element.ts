import { Component, computed, ElementRef, inject, signal, viewChildren } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ElementToolbarItem, MultiViewElementContext, TextEdit } from '@meridian/resources';
import { Icon } from '@meridian/ui';
import { CommandLink, MissionFocus } from '@mc/model';
import {
  describeStep,
  EXAMPLES,
  Step,
  STEP_KINDS,
  withLine,
  withLineAfter,
  withLinesSwapped,
  withoutLine,
} from './procedure';
import { ProcedureFile } from './procedure-file';
import { ProcedureRunner, StepState } from './procedure-runner';

const NAMES: Readonly<Record<StepState, string>> = {
  todo: 'To do',
  running: 'Running',
  done: 'Done',
  failed: 'Failed',
};
const ICONS: Readonly<Record<StepState, string | null>> = {
  todo: null,
  running: 'mc-step-running',
  done: 'check',
  failed: 'error',
};

/**
 * The Steps element of a procedure: one row for each step, which can be changed, moved, added
 * and removed. While the procedure runs, it shows how far it is. Every change is a change of the
 * text, so the Source follows, and comments stay.
 */
@Component({
  selector: 'mc-steps-element',
  imports: [Icon],
  template: `
    <header>
      <h2>{{ data.title() }}</h2>
      <p>{{ status() }}</p>
    </header>
    @for (problem of data.procedure().problems; track problem.line) {
      <p class="problem" role="alert">{{ problem.problem }}</p>
    }
    <ol aria-label="Steps">
      @for (row of rows(); track $index; let i = $index) {
        <li
          [class]="row.state"
          [class.selected]="i === selected()"
          [attr.aria-current]="row.state === 'running' ? 'step' : null"
          (focusin)="selected.set(i)"
        >
          <span class="number">{{ i + 1 }}</span>
          <span class="state">
            @if (row.icon; as icon) {
              <mp-icon [name]="icon" [size]="16" [label]="row.stateName" />
            }
          </span>
          @if (runningHere()) {
            <span class="text">{{ row.text }}</span>
            <span class="hint">{{ row.state === 'running' ? run()?.waiting() : '' }}</span>
          } @else {
            <select
              #kind
              [attr.aria-label]="'Step ' + (i + 1) + ', what to do'"
              (change)="setKind(row.step, $event)"
            >
              @for (option of kinds; track option) {
                <option [value]="option" [selected]="option === row.step.kind">{{ option }}</option>
              }
            </select>
            <input
              type="text"
              spellcheck="false"
              [attr.aria-label]="'Step ' + (i + 1) + ', details'"
              [attr.aria-invalid]="row.step.problem ? true : null"
              [attr.aria-describedby]="id + i"
              [value]="row.step.argument"
              (change)="setArgument(row.step, $event)"
            />
            <span class="hint" [class.problem]="row.step.problem" [id]="id + i">{{
              row.step.problem ?? row.text
            }}</span>
          }
        </li>
      } @empty {
        <li class="empty">No steps yet. Add one with the toolbar.</li>
      }
    </ol>
  `,
  styleUrl: './steps-element.css',
})
export class StepsElement {
  private static count = 0;
  private readonly context = inject(MultiViewElementContext);
  private readonly runner = inject(ProcedureRunner);
  private readonly focus = lookupSignal(MissionFocus);
  private readonly link = lookupSignal(CommandLink);
  private readonly kindFields = viewChildren<string, ElementRef<HTMLElement>>('kind', {
    read: ElementRef,
  });
  protected readonly data = this.context.dataObject as ProcedureFile;
  protected readonly id = `mc-steps-${String(++StepsElement.count)}-`;
  protected readonly kinds = STEP_KINDS;
  /** The row that the toolbar works on. */
  protected readonly selected = signal(0);

  /** The last run of this file, if it was the last of all. */
  protected readonly run = computed(() => {
    const run = this.runner.run();
    return run?.file === this.data ? run : null;
  });
  protected readonly runningHere = computed(() => this.run()?.outcome() === 'running');

  protected readonly rows = computed(() => {
    const run = this.run();
    const states = run?.states() ?? [];
    const steps = this.runningHere() ? (run?.steps ?? []) : this.data.procedure().steps;
    // The marks of a finished run stay as long as the steps are the same ones.
    const same = run?.steps.length === steps.length;
    return steps.map((step, i) => {
      const state: StepState = (same ? states[i] : undefined) ?? 'todo';
      return {
        step,
        state,
        stateName: NAMES[state],
        icon: ICONS[state],
        text: describeStep(step),
      };
    });
  });

  protected readonly status = computed(() => {
    const run = this.run();
    const outcome = run?.outcome();
    if (run && outcome === 'running') return `Running on ${run.satellite.name}`;
    const satellite = this.focus()?.satellite();
    const last = run
      ? ` Last run, on ${run.satellite.name}: ${{ done: 'finished', failed: 'failed', stopped: 'stopped', running: '' }[run.outcome()]}.`
      : '';
    if (!satellite) return `Select a satellite to run it on.${last}`;
    const contact = this.link()?.contact(satellite.id);
    const where = contact ? `in contact with ${contact.name}` : 'not in contact';
    return `Runs on ${satellite.name}, which is ${where}.${last}`;
  });

  constructor() {
    const idle = () => !this.runningHere();
    const step = () => this.rows()[this.selected()]?.step;
    const item = (
      id: string,
      label: string,
      icon: string,
      run: () => void,
      enabled: () => boolean,
    ): ElementToolbarItem => ({ id, label, icon, run, enabled: () => idle() && enabled() });
    this.context.toolbar.set([
      item(
        'add',
        'Add Step',
        'plus',
        () => {
          this.add();
        },
        () => true,
      ),
      item(
        'remove',
        'Remove Step',
        'delete',
        () => {
          this.remove();
        },
        () => step() !== undefined,
      ),
      item(
        'up',
        'Move Step Up',
        'arrow-up',
        () => {
          this.move(-1);
        },
        () => this.selected() > 0,
      ),
      item(
        'down',
        'Move Step Down',
        'arrow-down',
        () => {
          this.move(1);
        },
        () => this.selected() < this.rows().length - 1,
      ),
    ]);
  }

  protected setKind(step: Step, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const kind = STEP_KINDS.find((k) => k === value) ?? step.kind;
    // An example that nobody touched makes way for the one of the new kind.
    const argument =
      step.argument === EXAMPLES[step.kind] || step.argument === ''
        ? EXAMPLES[kind]
        : step.argument;
    this.edit(`Change Step`, withLine(this.text(), step.line, `${kind} ${argument}`));
  }

  protected setArgument(step: Step, event: Event): void {
    const argument = (event.target as HTMLInputElement).value.trim();
    this.edit('Change Step', withLine(this.text(), step.line, `${step.kind} ${argument}`));
  }

  private add(): void {
    const step = this.rows()[this.selected()]?.step;
    this.edit('Add Step', withLineAfter(this.text(), step?.line ?? null, `note ${EXAMPLES.note}`));
    this.reach(step ? this.selected() + 1 : 0);
  }

  private remove(): void {
    const step = this.rows()[this.selected()]?.step;
    if (!step) return;
    this.edit('Remove Step', withoutLine(this.text(), step.line));
    this.reach(Math.max(0, Math.min(this.selected(), this.rows().length - 1)));
  }

  private move(by: 1 | -1): void {
    const step = this.rows()[this.selected()]?.step;
    const other = this.rows()[this.selected() + by]?.step;
    if (!step || !other) return;
    this.edit('Move Step', withLinesSwapped(this.text(), step.line, other.line));
    this.reach(this.selected() + by);
  }

  private reach(index: number): void {
    this.selected.set(index);
    setTimeout(() => this.kindFields()[this.selected()]?.nativeElement.focus());
  }

  private text(): string {
    return this.data.text() ?? '';
  }

  private edit(label: string, after: string): void {
    const before = this.text();
    if (after === before) return;
    this.data.setText(after);
    this.context.undoRedo.addEdit(new TextEdit(this.data, label, before, after, false));
  }
}
