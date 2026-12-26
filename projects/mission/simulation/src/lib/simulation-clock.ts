import { DestroyRef, inject, Injectable, signal, untracked } from '@angular/core';
import { ClockRate, MissionClock } from '@mc/model';

/** When the mission starts: a fixed time, so that every visit begins with the same sky. */
export const MISSION_START = Date.parse('2027-01-15T06:00:00Z');

const TICK_MS = 250;

/** The mission clock: real time since the last change of rate, scaled and added to an anchor. */
@Injectable()
export class SimulationClock implements MissionClock {
  private anchor = { real: performance.now(), mission: MISSION_START };
  private readonly currentTime = signal(MISSION_START);
  private readonly currentRate = signal<ClockRate>(1);
  private readonly isPaused = signal(false);

  readonly time = this.currentTime.asReadonly();
  readonly rate = this.currentRate.asReadonly();
  readonly paused = this.isPaused.asReadonly();

  constructor() {
    const timer = setInterval(() => {
      this.tick();
    }, TICK_MS);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
    });
  }

  now(): number {
    if (untracked(this.isPaused)) return this.anchor.mission;
    const elapsed = performance.now() - this.anchor.real;
    return this.anchor.mission + elapsed * untracked(this.currentRate);
  }

  setRate(rate: ClockRate): void {
    this.moveAnchor();
    this.currentRate.set(rate);
  }

  setPaused(paused: boolean): void {
    this.moveAnchor();
    this.isPaused.set(paused);
  }

  /** Continues from the present mission time, so that a change of rate never jumps. */
  private moveAnchor(): void {
    this.anchor = { real: performance.now(), mission: this.now() };
    this.tick();
  }

  private tick(): void {
    this.currentTime.set(this.now());
  }
}
