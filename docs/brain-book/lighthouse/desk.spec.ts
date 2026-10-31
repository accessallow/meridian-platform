import {
  ActionService,
  actionsModule,
  provideMeridianActions,
  registerActions,
} from '@meridian/actions';
import {
  AbstractLookup,
  coreModule,
  defineModule,
  InstanceContent,
  PreferencesService,
} from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { notificationsModule } from '@meridian/notifications';
import { createTestPlatform } from '@meridian/testing';
import { checkContrast, DARK_TOKENS, LIGHT_TOKENS, uiModule } from '@meridian/ui';
import { solveTicketAction } from './actions';
import { LIGHTHOUSE } from './branding';
import { deskDataModule } from './memory-store';
import { deskModelModule, Ticket, TicketStore } from './model';

// The Solve action alone, without the views it would need in the app.
const actionsOnly = defineModule({
  id: 'desk.test',
  displayName: 'Desk actions',
  version: '1.0.0',
  dependencies: { 'meridian.actions': '^0.1.0', 'desk.model': '^1.0.0' },
  layer: registerActions(solveTicketAction),
});

describe('Solve', () => {
  it('is enabled for unsolved tickets and solves them', async () => {
    const test = await createTestPlatform({
      modules: [
        coreModule,
        uiModule,
        actionsModule,
        dialogsModule,
        notificationsModule,
        deskModelModule,
        deskDataModule,
        actionsOnly,
      ],
      providers: [provideMeridianActions({ isMac: false })],
    });
    test.inject(PreferencesService).forModule('desk.ui').get('confirmSolve', true).set(false);
    const store = test.lookup.lookup(TicketStore);
    const ticket = store?.tickets().find((t) => t.status === 'new');
    if (!store || !ticket) throw new Error('No store');

    // Pretend a view selected the ticket: put it in the global context.
    const selection = new InstanceContent();
    test.globalContext.setActiveLookup(new AbstractLookup(selection));
    const actions = test.inject(ActionService);
    expect(actions.state(solveTicketAction).enabled()).toBe(false);

    selection.add(ticket, Ticket);
    expect(actions.state(solveTicketAction).enabled()).toBe(true);

    await actions.perform('desk.ticket.solve');
    expect(store.tickets().find((t) => t.id === ticket.id)?.status).toBe('solved');
  });
});

describe('Lighthouse branding', () => {
  it('keeps every colour pair readable in both themes', () => {
    expect(checkContrast({ ...LIGHT_TOKENS, ...LIGHTHOUSE.tokens?.light })).toEqual([]);
    expect(checkContrast({ ...DARK_TOKENS, ...LIGHTHOUSE.tokens?.dark })).toEqual([]);
  });
});
