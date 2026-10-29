import { actionsModule } from '@meridian/actions';
import { coreModule } from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { notificationsModule } from '@meridian/notifications';
import { progressModule } from '@meridian/progress';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { windowsModule } from '@meridian/windows';
import packageJson from '../../package.json';
import { shellModule } from './shell-module';

describe('shellModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(shellModule, packageJson);
  });

  it('boots on the platform module system together with the modules it depends on', async () => {
    const { report } = await createTestPlatform({
      modules: [
        shellModule,
        notificationsModule,
        progressModule,
        dialogsModule,
        windowsModule,
        actionsModule,
        uiModule,
        coreModule,
      ],
    });
    expect(report?.diagnostics).toEqual([]);
    expect(report?.enabled).toEqual([
      'meridian.core',
      'meridian.ui',
      'meridian.actions',
      'meridian.windows',
      'meridian.dialogs',
      'meridian.progress',
      'meridian.notifications',
      'meridian.shell',
    ]);
  });
});
