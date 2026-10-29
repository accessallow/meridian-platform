import { defineModule } from '@meridian/core';
import { CRM_LOGO_ICON } from './branding';

/**
 * The `crm.branding` module: CRM Studio's icons in the registry. The rest of the branding (name,
 * splash, tokens, string overrides) is the `CRM_BRANDING` object the application boots with.
 */
export const crmBrandingModule = defineModule({
  id: 'crm.branding',
  displayName: 'CRM Branding',
  description: "CRM Studio's branding: name, icons, splash, tokens and string overrides.",
  version: '0.1.0',
  dependencies: { 'meridian.core': '^0.1.0', 'meridian.ui': '^0.1.0' },
  layer: { Icons: [{ id: 'crm-logo', attrs: { ...CRM_LOGO_ICON } }] },
});
