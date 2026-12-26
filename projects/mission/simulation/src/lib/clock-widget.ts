import { Component, computed, inject } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { formatMissionTime, MissionClock } from '@mc/model';
import { SimulationSettings } from './simulation-settings';

/** The status bar's mission clock: the time, and the rate when it is not real time. */
@Component({
  selector: 'mc-clock-widget',
  template: `
    @if (clock(); as clock) {
      <span class="time" role="timer" aria-label="Mission time">{{ time() }} UTC</span>
      @if (clock.paused()) {
        <span class="state">Paused</span>
      } @else if (clock.rate() !== 1) {
        <span class="state">×{{ clock.rate() }}</span>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      gap: var(--mp-space-3);
      color: var(--mp-color-text);
    }
    .time {
      font-family: var(--mp-font-family-mono);
      font-variant-numeric: tabular-nums;
    }
    .state {
      font-weight: 600;
      color: var(--mp-color-warning);
    }
  `,
})
export class ClockWidget {
  protected readonly clock = lookupSignal(MissionClock);
  private readonly settings = inject(SimulationSettings);
  protected readonly time = computed(() => {
    const time = this.clock()?.time() ?? 0;
    const text = formatMissionTime(time);
    return this.settings.dayOfYear()
      ? `${text.slice(0, 5)}${dayOfYear(time)}${text.slice(10)}`
      : text;
  });
}

/** The day of the year in three digits: 1 January is `001`. */
function dayOfYear(time: number): string {
  const start = Date.UTC(new Date(time).getUTCFullYear(), 0, 1);
  return String(Math.floor((time - start) / 86_400_000) + 1).padStart(3, '0');
}
