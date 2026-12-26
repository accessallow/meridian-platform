import { expectDescriptorMatchesPackage } from '@meridian/testing';
import { checkContrast, DARK_TOKENS, LIGHT_TOKENS } from '@meridian/ui';
import packageJson from '../../package.json';
import { MISSION_BRANDING, MISSION_LOGO_URI } from './branding';
import { missionBrandingModule } from './branding-module';

describe('missionBrandingModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(missionBrandingModule, packageJson);
  });
});

describe('MISSION_BRANDING', () => {
  it('keeps WCAG AA contrast with its colours', () => {
    expect(checkContrast({ ...LIGHT_TOKENS, ...MISSION_BRANDING.tokens.light })).toEqual([]);
    expect(checkContrast({ ...DARK_TOKENS, ...MISSION_BRANDING.tokens.dark })).toEqual([]);
  });

  it('has a logo that needs no request', () => {
    expect(MISSION_LOGO_URI).toMatch(/^data:image\/svg\+xml,/);
  });
});
