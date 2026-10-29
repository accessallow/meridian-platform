import { defineModule } from '@meridian/core';
import { navigatorPanels } from '@meridian/explorer';
import { Customer } from '@crm/model';

/**
 * The `crm.navigator` module: a Navigator panel for whatever customer the global context holds,
 * from any view. It does not depend on `crm.explorer`.
 */
export const crmNavigatorModule = defineModule({
  id: 'crm.navigator',
  displayName: 'CRM Navigator',
  description: "The Navigator panel of the selected customer's orders.",
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'crm.model': '^0.1.0',
  },
  layer: navigatorPanels({
    id: 'crm.customerOrders',
    contextType: Customer.name,
    displayName: 'Orders',
    position: 100,
    component: () => import('./customer-orders-panel').then((m) => m.CustomerOrdersPanel),
  }),
});
