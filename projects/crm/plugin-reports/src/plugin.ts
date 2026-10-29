import { submenu } from '@meridian/actions';
import { defineModule, mergeLayers } from '@meridian/core';
import { registerViews } from '@meridian/windows';

/**
 * The `crm.reports` plugin: built and served separately, listed in the plugin catalogue and
 * installed at runtime from the Plugin Manager. It adds a Reports menu and the Sales Dashboard.
 */
export const plugin = defineModule({
  id: 'crm.reports',
  displayName: 'CRM Reports',
  description: 'Sales dashboard and reports for Meridian CRM Studio.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
  layer: mergeLayers(
    { Menu: [submenu('Reports', '&Reports', 700)] },
    registerViews({
      id: 'crm.reports.dashboard',
      component: () => import('./dashboard').then((m) => m.SalesDashboard),
      mode: 'editor',
      displayName: 'Sales Dashboard',
      icon: 'properties',
      menuPath: 'Menu/Reports',
      menuPosition: 100,
    }),
  ),
});
