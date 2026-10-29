import { inject } from '@angular/core';
import {
  defineAction,
  fuzzyMatch,
  quickSearchProvider,
  QuickSearchItem,
  QuickSearchProvider,
  registerActions,
} from '@meridian/actions';
import { defineModule, mergeLayers, msg } from '@meridian/core';
import { registerOptionsCategories, registerOptionsPanels } from './options-registry';
import { OptionsService } from './options-service';

const panels = {
  appearance: () => import('./panels/appearance-options').then((m) => m.AppearanceOptions),
  keymap: () => import('./panels/keymap-options').then((m) => m.KeymapOptions),
  general: () => import('./panels/general-options').then((m) => m.GeneralOptions),
};

/** Tools › Options: the Options dialog. */
export const optionsAction = defineAction({
  id: 'meridian.options.show',
  category: 'Tools',
  displayName: msg('meridian.options.show'),
  icon: 'properties',
  keybinding: 'Ctrl+Alt+S',
  keywords: ['settings', 'preferences'],
  references: [{ path: 'Menu/Tools', position: 9000 }],
  perform: () => inject(OptionsService).show(),
});

/** Quick Search over the options panels: opens the dialog at the chosen panel. */
export class OptionsSearchProvider implements QuickSearchProvider {
  private readonly service = inject(OptionsService);

  search(query: string): readonly QuickSearchItem[] {
    return this.service.categories().flatMap((category) =>
      category.panels.flatMap((panel) => {
        const title = `${category.displayName} › ${panel.displayName}`;
        const terms = [title, ...category.keywords, ...panel.keywords].join(' ');
        const inTitle = fuzzyMatch(query, title);
        const match = inTitle ?? fuzzyMatch(query, terms);
        if (!match) return [];
        return [
          {
            id: panel.path,
            title,
            icon: category.icon ?? 'properties',
            score: match.score,
            ranges: inTitle?.ranges ?? [],
            run: () => this.service.show(panel.path),
          },
        ];
      }),
    );
  }
}

/**
 * The `meridian.options` module: Tools › Options (`Ctrl+Alt+S`), the Appearance, Keymap and
 * General panels, and Quick Search over every options panel.
 */
export const optionsModule = defineModule({
  id: 'meridian.options',
  displayName: 'Meridian Options',
  description: 'Options dialog and preferences.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: mergeLayers(
    registerActions(optionsAction),
    {
      QuickSearch: [
        quickSearchProvider('options', {
          category: msg('meridian.options.title'),
          position: 300,
          provider: () => OptionsSearchProvider,
        }),
      ],
    },
    registerOptionsCategories(
      {
        id: 'general',
        displayName: msg('meridian.options.general'),
        icon: 'properties',
        position: 100,
        keywords: ['language', 'locale', 'delete', 'confirm'],
      },
      {
        id: 'appearance',
        displayName: msg('meridian.options.appearance'),
        icon: 'info',
        position: 200,
        keywords: ['theme', 'dark', 'light', 'density', 'font', 'contrast'],
      },
      {
        id: 'keymap',
        displayName: msg('meridian.options.keymap'),
        icon: 'keyboard',
        position: 300,
        keywords: ['shortcut', 'key', 'binding', 'eclipse'],
      },
    ),
    registerOptionsPanels(
      {
        id: 'general',
        category: 'general',
        displayName: msg('meridian.options.general'),
        position: 100,
        component: panels.general,
      },
      {
        id: 'theme',
        category: 'appearance',
        displayName: msg('meridian.options.theme'),
        position: 100,
        component: panels.appearance,
      },
      {
        id: 'keymap',
        category: 'keymap',
        displayName: msg('meridian.options.keymap'),
        position: 100,
        component: panels.keymap,
      },
    ),
  ),
});
