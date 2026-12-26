import { inject, Injectable, signal } from '@angular/core';
import { WindowManager } from '@meridian/windows';
import { GroundStation } from '@mc/model';

/** The id of the Passes view. */
export const PASSES_VIEW = 'mc.passesView';

/**
 * Asks the Passes view to select the next pass over a station. It names the station and not the
 * pass: the plan finds its passes again and again, and may still be looking for the first ones.
 */
@Injectable()
export class PassRequests {
  private readonly windows = inject(WindowManager);
  private readonly request = signal<GroundStation | null>(null);
  /** The station whose next pass to select, until the view has. */
  readonly requested = this.request.asReadonly();

  /** The view has selected it. */
  done(): void {
    this.request.set(null);
  }

  /** Opens the view on the next pass over `station`. */
  async show(station: GroundStation): Promise<void> {
    this.request.set(station);
    await this.windows.open(PASSES_VIEW);
  }
}
