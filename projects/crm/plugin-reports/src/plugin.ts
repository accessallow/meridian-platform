import { submenu } from '@meridian/actions';
import { defineModule, mergeLayers } from '@meridian/core';
import { registerOptionsCategories, registerOptionsPanels } from '@meridian/options';
import { registerMultiViewElements } from '@meridian/resources';
import { registerViews } from '@meridian/windows';
import { CUSTOMER_MIME_TYPE } from '@crm/model';

/**
 * The `crm.reports` plugin: built and served separately, listed in the plugin catalogue and
 * installed at runtime from the Plugin Manager, without a reload. It adds a Reports menu, the
 * Sales Dashboard, a Reports options panel, a `reports` role (layout), and an Insights element
 * on the customer editor that `crm.editor` owns.
 */
export const plugin = defineModule({
  id: 'crm.reports',
  displayName: 'CRM Reports',
  description: 'Sales dashboard and reports for Meridian CRM Studio.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.options': '^0.1.0',
    'meridian.resources': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'crm.model': '^0.1.0',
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
    {
      'Windows/Roles': [
        {
          id: 'reports',
          attrs: { displayName: 'Reports', views: ['crm.reports.dashboard', 'crm.customers'] },
        },
      ],
    },
    registerOptionsCategories({
      id: 'reports',
      displayName: 'Reports',
      icon: 'properties',
      position: 500,
      keywords: ['chart', 'dashboard', 'months'],
    }),
    registerOptionsPanels({
      id: 'reports',
      category: 'reports',
      displayName: 'Dashboard',
      keywords: ['revenue', 'cancelled'],
      component: () => import('./reports-options').then((m) => m.ReportsOptions),
    }),
    registerMultiViewElements({
      id: 'insights',
      mimeType: CUSTOMER_MIME_TYPE,
      displayName: 'Insights',
      position: 1500,
      component: () => import('./insights').then((m) => m.CustomerInsights),
    }),
  ),
});
