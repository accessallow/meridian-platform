import { registerActions, submenu } from '@meridian/actions';
import { defineModule, mergeLayers } from '@meridian/core';
import { navigatorPanels } from '@meridian/explorer';
import { registerOptionsCategories, registerOptionsPanels } from '@meridian/options';
import { registerViews } from '@meridian/windows';
import { newTicketAction, solveTicketAction } from './actions';
import { Ticket } from './model';

/** The Help Desk UI: the Tickets window, the Tickets menu and toolbar, a Navigator panel, options. */
export const deskModule = defineModule({
  id: 'desk.ui',
  displayName: 'Help Desk',
  version: '1.0.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.notifications': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.options': '^0.1.0',
    'desk.model': '^1.0.0',
  },
  layer: mergeLayers(
    { Menu: [submenu('Tickets', '&Tickets', 400)], Toolbars: [submenu('Desk', 'Desk', 400)] },
    registerActions(newTicketAction, solveTicketAction),
    registerViews({
      id: 'desk.tickets',
      component: () => import('./tickets-view').then((m) => m.TicketsView),
      mode: 'explorer',
      displayName: 'Tickets',
      icon: 'folder',
      openAtStartup: true,
      persistence: 'always',
    }),
    navigatorPanels({
      id: 'desk.ticketSummary',
      contextType: Ticket.name,
      displayName: 'Ticket',
      component: () => import('./ticket-panel').then((m) => m.TicketPanel),
    }),
    registerOptionsCategories({ id: 'desk', displayName: 'Help Desk', icon: 'tasks' }),
    registerOptionsPanels({
      id: 'desk',
      category: 'desk',
      displayName: 'Tickets',
      keywords: ['solve', 'confirm'],
      component: () => import('./desk-options').then((m) => m.DeskOptions),
    }),
  ),
});
