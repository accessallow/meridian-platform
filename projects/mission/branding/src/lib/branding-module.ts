import { defineModule } from '@meridian/core';
import { MISSION_LOGO_ICON } from './branding';

/**
 * The `mc.branding` module: Mission Control's icons in the registry. The rest of the branding
 * (name, splash, tokens, string overrides) is the `MISSION_BRANDING` object the application
 * boots with.
 */
export const missionBrandingModule = defineModule({
  id: 'mc.branding',
  displayName: 'Mission Control Branding',
  description: "Mission Control's branding: name, icons, splash, tokens and string overrides.",
  version: '0.1.0',
  dependencies: { 'meridian.core': '^0.1.0', 'meridian.ui': '^0.1.0' },
  layer: { Icons: [{ id: 'mission-logo', attrs: { ...MISSION_LOGO_ICON } }] },
});
