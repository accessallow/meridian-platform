import { defineModule } from '@meridian/core';
import { registerViews } from '@meridian/windows';

/** The `crm.explorer` module: the Customers explorer view. */
export const crmExplorerModule = defineModule({
  id: 'crm.explorer',
  displayName: 'CRM Explorer',
  description: 'The Customers explorer.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'crm.model': '^0.1.0',
  },
  layer: registerViews({
    id: 'crm.customers',
    component: () => import('./customers-explorer').then((m) => m.CustomersExplorer),
    mode: 'explorer',
    displayName: 'Customers',
    icon: 'users',
    openAtStartup: true,
    persistence: 'always',
    menuPosition: 100,
  }),
});
