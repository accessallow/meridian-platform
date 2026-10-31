import { ActionService, actionsModule, provideMeridianActions } from '@meridian/actions';
import { AbstractLookup, coreModule, InstanceContent } from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { NotificationService, notificationsModule } from '@meridian/notifications';
import { IOProvider, outputModule } from '@meridian/output';
import { progressModule } from '@meridian/progress';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, windowsModule } from '@meridian/windows';
import { Customer, modelModule, seedData } from '@crm/model';
import { crmActionsModule, exportCustomersAction } from './actions-module';
import { customersCsv } from './crm-tasks';

describe('Export to CSV', () => {
  it('follows the selection and writes the selected customers to the Output', async () => {
    const test = await createTestPlatform({
      modules: [
        coreModule,
        uiModule,
        actionsModule,
        windowsModule,
        dialogsModule,
        progressModule,
        outputModule,
        notificationsModule,
        modelModule,
        crmActionsModule,
      ],
      providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
    });
    const [ada, bob] = seedData().customers;
    if (!ada || !bob) throw new Error('No sample customers');

    // Pretend a view selected the customers: put them in the global context.
    const selection = new InstanceContent();
    test.globalContext.setActiveLookup(new AbstractLookup(selection));
    const actions = test.inject(ActionService);
    expect(actions.state(exportCustomersAction).enabled()).toBe(false);

    selection.add(ada, Customer);
    selection.add(bob, Customer);
    expect(actions.state(exportCustomersAction).enabled()).toBe(true);

    await actions.perform('crm.customer.export');
    const lines = test
      .inject(IOProvider)
      .getIO('Export')
      .lines()
      .map((line) => line.text);
    expect(lines).toEqual(expect.arrayContaining(customersCsv([ada, bob]).split('\n')));
    expect(lines.at(-1)).toBe('Exported 2 customers.');
    expect(test.inject(NotificationService).notifications()[0]?.title).toBe('Export finished');
  });
});
