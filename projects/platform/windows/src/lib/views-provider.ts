import { inject, untracked } from '@angular/core';
import { fuzzyMatch, QuickSearchItem, QuickSearchProvider } from '@meridian/actions';
import { I18nService } from '@meridian/core';
import { WindowManager } from './window-manager';

/** Quick Search over open windows (to switch to them) and registered views (to open them). */
export class ViewsQuickSearchProvider implements QuickSearchProvider {
  private readonly windows = inject(WindowManager);
  private readonly i18n = inject(I18nService);

  search(query: string): readonly QuickSearchItem[] {
    return untracked(() => {
      const items: QuickSearchItem[] = [];
      const openViews = new Set<string>();
      for (const instance of this.windows.instances()) {
        openViews.add(instance.definition.id);
        const title = instance.context.displayName();
        const match = fuzzyMatch(query, title);
        if (!match) continue;
        items.push({
          id: `open:${instance.instanceId}`,
          title,
          detail: 'Open window',
          score: match.score + 1,
          ranges: match.ranges,
          ...(instance.context.icon() ? { icon: instance.context.icon() ?? '' } : {}),
          run: () => {
            this.windows.activate(instance.instanceId, true);
          },
        });
      }
      for (const view of this.windows.views().values()) {
        if (openViews.has(view.id)) continue;
        const title = this.i18n.format(view.displayName);
        const match = fuzzyMatch(query, title);
        if (!match) continue;
        items.push({
          id: `view:${view.id}`,
          title,
          detail: 'Open',
          score: match.score,
          ranges: match.ranges,
          ...(view.icon ? { icon: view.icon } : {}),
          run: () => this.windows.open(view.id).then(() => undefined),
        });
      }
      return items;
    });
  }
}
