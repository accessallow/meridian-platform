import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ViewContext } from '@meridian/windows';
import { Fleet, MissionClock, MissionFocus, Satellite } from '@mc/model';

/** Asks the globe to turn towards the satellite in focus. */
@Injectable()
export class GlobeRequests {
  private readonly count = signal(0);
  /** Changes with every request. */
  readonly centre = this.count.asReadonly();

  requestCentre(): void {
    this.count.update((n) => n + 1);
  }
}

/** What the globe and the map have in common: the fleet, the time and the satellite in focus. */
@Injectable()
export class MissionScene {
  private readonly view = inject(ViewContext);
  private readonly fleet = lookupSignal(Fleet);
  private readonly focus = lookupSignal(MissionFocus);
  readonly clock = lookupSignal(MissionClock);
  readonly satellites = computed(() => this.fleet()?.satellites() ?? []);
  readonly stations = computed(() => this.fleet()?.stations() ?? []);
  readonly focused = computed(() => this.focus()?.satellite() ?? null);
  /** Whether anybody can see the view. */
  readonly showing = this.view.showing;

  constructor() {
    // The satellite in focus is this view's context, so Properties and the actions follow it.
    effect(() => {
      this.focus()?.node();
      untracked(() => {
        this.publish();
      });
    });
  }

  select(satellite: Satellite): void {
    this.focus()?.select(satellite);
    // At once, not in the effect: activating the view before that would select the old satellite.
    this.publish();
  }

  /** Selects by id, for a `<select>` element. */
  selectId(id: string): void {
    const satellite = untracked(this.satellites).find((s) => s.id === id);
    if (satellite) this.select(satellite);
  }

  private publish(): void {
    const node = this.focus()?.node();
    this.view.activatedNodes.set(node ? [node] : []);
  }
}
