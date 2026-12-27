import { Component, computed, inject } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { CommandLink, MissionClock, PassPlan } from '@mc/model';
import { SATELLITE_ICON, STEP_ICONS } from './flow-icons';
import { lasting, waitingFor } from './lasting';
import { describeStep } from './procedure';
import { RunDesk } from './procedure-desk';
import { ProcedureRun, ProcedureRunner } from './procedure-runner';

/** How a run stands, for the eye and in words. */
type Standing = 'deciding' | 'held' | 'running' | 'failed' | 'stopped' | 'done';

const STANDINGS: Readonly<Record<Standing, { readonly name: string; readonly icon: string }>> = {
  deciding: { name: 'Your decision', icon: STEP_ICONS.confirm },
  held: { name: 'On hold', icon: 'M9 6v12M15 6v12' },
  running: { name: 'Running', icon: 'M8 5l11 7-11 7z' },
  failed: { name: 'Failed', icon: STEP_ICONS.failed },
  stopped: { name: 'Stopped', icon: 'M7 7h10v10H7z' },
  done: { name: 'Finished', icon: STEP_ICONS.done },
};

function standingOf(run: ProcedureRun): Standing {
  const outcome = run.outcome();
  if (outcome !== 'running') return outcome;
  if (run.deciding()) return 'deciding';
  return run.held() ? 'held' : 'running';
}

/**
 * The Running Procedures view: every satellite that a procedure runs on, or ran on last, with how
 * far it is, what it waits for, and the buttons to hold, to abort and to go to its screen.
 */
@Component({
  selector: 'mc-runs-view',
  templateUrl: './runs-view.html',
  styleUrl: './runs-view.css',
})
export class RunsView {
  private readonly runner = inject(ProcedureRunner);
  private readonly desk = inject(RunDesk);
  private readonly clock = lookupSignal(MissionClock);
  private readonly link = lookupSignal(CommandLink);
  private readonly plan = lookupSignal(PassPlan);
  protected readonly satelliteIcon = SATELLITE_ICON;

  private readonly time = computed(() => Math.floor((this.clock()?.time() ?? 0) / 1000) * 1000);

  /** Those under way first, each group in the order they started: a row does not jump about. */
  private readonly runs = computed(() => {
    const runs = [...this.runner.runs()].reverse();
    const active = this.runner.active();
    return [...runs.filter((r) => active.includes(r)), ...runs.filter((r) => !active.includes(r))];
  });

  protected readonly rows = computed(() => {
    const time = this.time();
    return this.runs().map((run) => {
      const states = run.states();
      const standing = standingOf(run);
      const done = states.filter((state) => state === 'done').length;
      const at = Math.min(done, run.steps.length - 1);
      const step = run.steps[at];
      return {
        run,
        standing,
        ...STANDINGS[standing],
        active: run.outcome() === 'running',
        held: run.held(),
        satellite: run.satellite.name,
        title: run.file.title(),
        states,
        done,
        count: `${String(at + 1)} of ${String(states.length)}`,
        step: standing === 'done' ? 'All steps are done' : step ? describeStep(step) : '',
        waiting: waitingFor(run, time),
        asks: run.question() !== null,
        contact: this.contact(run.satellite.id, time),
        lasting: lasting((run.ended() ?? time) - run.started),
      };
    });
  });

  protected readonly summary = computed(() => {
    const rows = this.rows().filter((row) => row.active);
    if (!rows.length) return 'No procedure is running';
    const count = (standing: Standing) => rows.filter((r) => r.standing === standing).length;
    const parts = [`${String(rows.length)} running`];
    if (count('held')) parts.push(`${String(count('held'))} on hold`);
    if (count('deciding')) parts.push(`${String(count('deciding'))} waiting for your decision`);
    return parts.join(', ');
  });

  protected show(run: ProcedureRun): void {
    void this.desk.show(run);
  }

  protected hold(run: ProcedureRun): void {
    this.runner.hold(run, !run.held());
  }

  protected answer(run: ProcedureRun, go: boolean): void {
    this.runner.answer(run, go);
  }

  protected abort(run: ProcedureRun): void {
    this.runner.stop(run);
  }

  private contact(satelliteId: string, time: number) {
    const station = this.link()?.contact(satelliteId);
    const pass = this.plan()
      ?.upcoming()
      .find((p) => p.satellite.id === satelliteId && p.end > time);
    if (station) {
      const left = pass ? `${lasting(pass.end - time)} left` : 'Now';
      return { name: `Contact: ${station.name}`, value: left, now: true };
    }
    return {
      name: pass ? `Next: ${pass.station.name}` : 'Next contact',
      value: pass ? `in ${lasting(pass.start - time)}` : '–',
      now: false,
    };
  }
}
