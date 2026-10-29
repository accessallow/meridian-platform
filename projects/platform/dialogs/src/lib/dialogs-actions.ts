import { inject } from '@angular/core';
import { defineAction } from '@meridian/actions';
import { ContributionRegistry, msg } from '@meridian/core';
import { TEMPLATES_FOLDER, WizardService } from './templates';

/** File › New…: the New wizard over the `Templates` folder. Enabled while templates exist. */
export const newAction = defineAction({
  id: 'meridian.dialogs.new',
  category: 'File',
  displayName: msg('meridian.dialogs.new'),
  icon: 'plus',
  keybinding: 'Ctrl+Alt+N',
  references: [
    { path: 'Menu/File', position: 100 },
    { path: 'Toolbars/File', position: 50 },
  ],
  enabledWhen: () => inject(ContributionRegistry).folder(TEMPLATES_FOLDER).subfolders().length > 0,
  perform: () =>
    inject(WizardService)
      .newFromTemplate()
      .then(() => undefined),
});
