import { inject, untracked } from '@angular/core';
import { ActionService } from '../action-service';
import { KeybindingService } from '../keys/keybinding-service';
import { parseMnemonic } from '../presenters/mnemonic';
import { fuzzyMatch } from './fuzzy';
import { QuickSearchItem, QuickSearchProvider } from './quick-search';

/** Quick Search over every enabled action, matched by label and keywords. */
export class ActionsQuickSearchProvider implements QuickSearchProvider {
  private readonly actions = inject(ActionService);
  private readonly keys = inject(KeybindingService);

  search(query: string): readonly QuickSearchItem[] {
    return untracked(() => {
      const items: QuickSearchItem[] = [];
      for (const { action } of this.actions.actions()) {
        const state = this.actions.state(action);
        if (!state.enabled()) continue;
        const title = parseMnemonic(state.displayName()).text;
        const byTitle = fuzzyMatch(query, title);
        const byKeyword = byTitle
          ? null
          : (action.keywords ?? []).map((k) => fuzzyMatch(query, k)).find((m) => m !== null);
        const match = byTitle ?? (byKeyword ? { score: byKeyword.score / 2, ranges: [] } : null);
        if (!match) continue;
        const shortcut = this.keys.shortcutFor(action.id);
        const detail = state.description();
        items.push({
          id: action.id,
          title,
          score: match.score,
          ranges: match.ranges,
          ...(detail ? { detail } : {}),
          ...(action.icon ? { icon: action.icon } : {}),
          ...(shortcut ? { shortcut } : {}),
          run: () => this.actions.perform(action).then(() => undefined),
        });
      }
      return items;
    });
  }
}
