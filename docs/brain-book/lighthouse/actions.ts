import { inject } from '@angular/core';
import { defineAction } from '@meridian/actions';
import { injectLookup, PreferencesService } from '@meridian/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { NotificationService } from '@meridian/notifications';
import { Ticket, TICKET_ACTIONS, TicketStore } from './model';

/** Tickets › New Ticket…: asks for a title, then files the ticket. */
export const newTicketAction = defineAction({
  id: 'desk.ticket.new',
  category: 'Tickets',
  displayName: '&New Ticket…',
  icon: 'plus',
  keybinding: 'Ctrl+Alt+J',
  keywords: ['create', 'issue', 'problem'],
  references: [
    { path: 'Menu/Tickets', position: 100 },
    { path: 'Toolbars/Desk', position: 100 },
  ],
  perform: async () => {
    // Inject before the first await: perform starts in the module's injection context.
    const dialogs = inject(DialogDisplayer);
    const store = injectLookup(TicketStore);
    const ask = new NotifyDescriptor.InputLine('What is the problem?', 'New Ticket', {
      validate: (text) => (text.trim() ? null : 'Describe the problem.'),
    });
    if ((await dialogs.notify(ask)) !== 'ok') return;
    store.create(ask.inputText().trim(), 'Help desk');
  },
});

/** Solve: marks the selected tickets solved. Enabled while unsolved tickets are selected. */
export const solveTicketAction = defineAction<Ticket>({
  id: 'desk.ticket.solve',
  category: 'Tickets',
  displayName: '&Solve',
  icon: 'check',
  context: { key: Ticket, cardinality: 'many' },
  enabledWhen: (tickets) => tickets.some((t) => t.status !== 'solved'),
  references: [
    { path: 'Menu/Tickets', position: 200 },
    { path: 'Toolbars/Desk', position: 200 },
    { path: TICKET_ACTIONS, position: 100 },
  ],
  perform: async (tickets) => {
    const store = injectLookup(TicketStore);
    const dialogs = inject(DialogDisplayer);
    const notifications = inject(NotificationService);
    const confirm = inject(PreferencesService).forModule('desk.ui').get('confirmSolve', true);
    if (confirm()) {
      const answer = await dialogs.notify(
        new NotifyDescriptor.Confirmation(`Solve ${String(tickets.length)} ticket(s)?`, {
          title: 'Solve',
          optionType: 'yesNo',
        }),
      );
      if (answer !== 'yes') return;
    }
    for (const ticket of tickets) store.save({ ...ticket, status: 'solved' });
    notifications.notify({
      title: `Solved ${String(tickets.length)} ticket(s)`,
      category: 'success',
    });
  },
});
