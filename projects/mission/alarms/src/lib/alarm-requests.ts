import { inject, Injectable, signal } from '@angular/core';
import { WindowManager } from '@meridian/windows';
import { Alarm } from '@mc/model';

/** The id of the Alarms view. */
export const ALARMS_VIEW = 'mc.alarmsView';

/** Asks the Alarms view to select an alarm. */
@Injectable()
export class AlarmRequests {
  private readonly windows = inject(WindowManager);
  private readonly request = signal<Alarm | null>(null);
  /** The alarm to select, until the view has. */
  readonly requested = this.request.asReadonly();

  /** The view has selected it. */
  done(): void {
    this.request.set(null);
  }

  /** Opens the view, on `alarm` if given. */
  show(alarm: Alarm | null = null): void {
    if (alarm) this.request.set(alarm);
    void this.windows.open(ALARMS_VIEW);
  }
}
