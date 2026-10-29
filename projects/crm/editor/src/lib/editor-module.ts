import { defineAction, registerActions } from '@meridian/actions';
import { defineModule, injectLookup, mergeLayers } from '@meridian/core';
import {
  registerDataObjectFactory,
  registerMimeTypes,
  registerMultiViewElements,
  ResourceObject,
  textSourceElement,
} from '@meridian/resources';
import { Customer, CUSTOMER_ACTIONS_FOLDER, CUSTOMER_MIME_TYPE, CustomerOpener } from '@crm/model';

const elements = () => import('./customer-elements');
const documents = () => import('./customer-document');

/** Open: the selected customers' editors. */
export const openCustomerAction = defineAction<Customer>({
  id: 'crm.customer.open',
  category: 'Customers',
  displayName: '&Open',
  icon: 'file',
  context: { key: Customer, cardinality: 'many' },
  references: [{ path: CUSTOMER_ACTIONS_FOLDER, position: 10 }],
  perform: async (customers) => {
    const opener = injectLookup(CustomerOpener);
    for (const customer of customers) await opener.open(customer);
  },
});

/**
 * The `crm.editor` module: customers open as `.customer.json` documents in a MultiView with
 * Form (validated), JSON Source and History. Save, Save All, the close prompt and per-element
 * undo come from the resources module.
 */
export const crmEditorModule = defineModule({
  id: 'crm.editor',
  displayName: 'CRM Editor',
  description: 'Customer documents: a MultiView with Form, JSON Source and History.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.resources': '^0.1.0',
    'crm.model': '^0.1.0',
  },
  services: [
    {
      id: 'crm.editor.opener',
      token: CustomerOpener,
      // The document code loads on first use.
      useFactory: (context): CustomerOpener => ({
        open: (customer) =>
          documents().then((m) => context.injector.get(m.CustomerDocuments).open(customer)),
      }),
    },
  ],
  layer: mergeLayers(
    registerActions(openCustomerAction),
    registerMimeTypes({
      mimeType: CUSTOMER_MIME_TYPE,
      suffixes: ['.customer.json'],
      displayName: 'Customer',
      icon: 'users',
      position: 100,
    }),
    registerDataObjectFactory(CUSTOMER_MIME_TYPE, () =>
      documents().then((m) => (resource: ResourceObject) => new m.CustomerDataObject(resource)),
    ),
    registerMultiViewElements(
      {
        id: 'form',
        mimeType: CUSTOMER_MIME_TYPE,
        displayName: 'Form',
        position: 100,
        component: () => elements().then((m) => m.CustomerForm),
      },
      {
        id: 'source',
        mimeType: CUSTOMER_MIME_TYPE,
        displayName: 'JSON Source',
        position: 1000,
        component: textSourceElement,
      },
      {
        id: 'history',
        mimeType: CUSTOMER_MIME_TYPE,
        displayName: 'History',
        position: 2000,
        component: () => elements().then((m) => m.CustomerHistory),
      },
    ),
  ),
});
