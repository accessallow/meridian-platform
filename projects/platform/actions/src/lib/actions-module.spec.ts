import { coreModule } from '@meridian/core';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import packageJson from '../../package.json';
import { ActionService } from './action-service';
import { actionsModule } from './actions-module';
import { CALLBACK_ACTIONS, CallbackKeys } from './callback-actions';
import { KeybindingService } from './keys/keybinding-service';
import { MenuModel } from './presenters/menu-model';
import { provideMeridianActions } from './provide-actions';

describe('actionsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(actionsModule, packageJson);
  });

  it('registers every built-in callback action with a label, icon and shortcut', async () => {
    const test = await createTestPlatform({
      modules: [coreModule, uiModule, actionsModule],
      providers: [provideMeridianActions({ isMac: false })],
    });
    const actions = test.inject(ActionService);
    const keys = test.inject(KeybindingService);

    expect(CALLBACK_ACTIONS.map((a) => a.key).sort()).toEqual(Object.values(CallbackKeys).sort());
    for (const action of CALLBACK_ACTIONS) {
      expect(actions.find(action.id)?.action).toBe(action);
      expect(actions.state(action).displayName()).not.toBe(`meridian.actions.${action.key}`);
      expect(action.icon).toBeTruthy();
      expect(keys.shortcutFor(action.id)).toBeTruthy();
    }
    expect(keys.shortcutFor('meridian.close')).toBe('Ctrl+Alt+W');
  });

  it('lays out the Edit menu and toolbars', async () => {
    const test = await createTestPlatform({
      modules: [coreModule, uiModule, actionsModule],
      providers: [provideMeridianActions({ isMac: false })],
    });
    const model = test.inject(MenuModel);
    const ids = (folder: string) =>
      model
        .items(folder)()
        .map((i) => (i.kind === 'separator' ? '-' : i.id.split('/').pop()));
    expect(ids('Menu/Edit')).toEqual([
      'meridian.undo',
      'meridian.redo',
      '-',
      'meridian.cut',
      'meridian.copy',
      'meridian.paste',
      'meridian.delete',
      'meridian.rename',
      '-',
      'meridian.selectAll',
      '-',
      'meridian.find',
    ]);
    expect(test.registry.folder('Toolbars').subfolders()).toEqual(['File', 'Edit']);
  });
});
