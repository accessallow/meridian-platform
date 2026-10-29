import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { GlobalActionMap } from './action-map';
import { ActionService } from './action-service';
import {
  KEYBINDING_OPTIONS,
  KeybindingOptions,
  KeybindingService,
} from './keys/keybinding-service';
import { MenuModel } from './presenters/menu-model';
import { QuickSearchService } from './quick-search/quick-search';

/**
 * Provides the action services next to the platform: the action registry, key bindings, menu
 * models and Quick Search. The shell calls this; tests add it to `createTestPlatform`.
 */
export function provideMeridianActions(options: KeybindingOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: KEYBINDING_OPTIONS, useValue: options },
    GlobalActionMap,
    ActionService,
    KeybindingService,
    MenuModel,
    QuickSearchService,
  ]);
}
