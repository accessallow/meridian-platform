import { inject, Injectable, signal } from '@angular/core';
import { WindowManager } from '@meridian/windows';
import { Approach, APPROACHES_VIEW } from './approach';

/** Asks the Close Approaches view to select an approach. */
@Injectable()
export class ApproachRequests {
  private readonly windows = inject(WindowManager);
  private readonly request = signal<Approach | null>(null);
  /** The approach to select, until the view has. */
  readonly requested = this.request.asReadonly();

  /** The view has selected it. */
  done(): void {
    this.request.set(null);
  }

  async show(approach: Approach | null): Promise<void> {
    this.request.set(approach);
    await this.windows.open(APPROACHES_VIEW);
  }
}
