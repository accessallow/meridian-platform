import { computed, effect, inject, Signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ViewContext } from '@meridian/windows';
import { MissionFocus, Satellite } from '@mc/model';

/**
 * The satellite in focus, for a view that shows it. The view publishes it as its own context, so
 * that Properties and the satellite's actions work while the view is active.
 */
export function injectFocus(): Signal<Satellite | null> {
  const view = inject(ViewContext);
  const focus = lookupSignal(MissionFocus);
  effect(() => {
    const node = focus()?.node();
    untracked(() => {
      view.activatedNodes.set(node ? [node] : []);
    });
  });
  return computed(() => focus()?.satellite() ?? null);
}
