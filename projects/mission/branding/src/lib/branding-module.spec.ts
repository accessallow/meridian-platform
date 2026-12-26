import { expectDescriptorMatchesPackage } from '@meridian/testing';
import { checkContrast, contrastRatio, DARK_TOKENS, LIGHT_TOKENS } from '@meridian/ui';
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

  it('has colours for the Flow view that are readable as text', () => {
    for (const [theme, brand] of [
      [LIGHT_TOKENS, MISSION_BRANDING.tokens.light],
      [DARK_TOKENS, MISSION_BRANDING.tokens.dark],
    ] as const) {
      const colors = Object.entries(brand).filter(([name]) => name.startsWith('color-flow-'));
      expect(colors).toHaveLength(7);
      for (const [name, color] of colors) {
        const ratio = contrastRatio(color, theme['color-surface'] ?? '');
        expect(ratio, name).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('has a logo that needs no request', () => {
    expect(MISSION_LOGO_URI).toMatch(/^data:image\/svg\+xml,/);
  });
});
