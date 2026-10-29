import { OPTIONS_PACKAGE } from './package-info';

describe('OPTIONS_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(OPTIONS_PACKAGE.name).toBe('@meridian/options');
    expect(OPTIONS_PACKAGE.dependsOn).toEqual([
      '@meridian/core',
      '@meridian/ui',
      '@meridian/actions',
      '@meridian/windows',
      '@meridian/dialogs',
    ]);
  });
});
