import { Component, computed } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { formatMissionTime, MissionClock } from '@mc/model';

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
  protected readonly time = computed(() => formatMissionTime(this.clock()?.time() ?? 0));
}
