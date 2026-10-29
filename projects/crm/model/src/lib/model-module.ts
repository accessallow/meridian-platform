import { defineModule } from '@meridian/core';

/**
 * The `crm.model` module: an API-only autoload module. It holds the CRM types and capability
 * tokens; every other CRM module depends on it, and on nothing else of the CRM.
 */
export const modelModule = defineModule({
  id: 'crm.model',
  displayName: 'CRM Model',
  description: 'CRM domain types and the CustomerRepository capability (API only).',
  version: '0.1.0',
  activation: 'autoload',
  dependencies: { 'meridian.core': '^0.1.0' },
});
