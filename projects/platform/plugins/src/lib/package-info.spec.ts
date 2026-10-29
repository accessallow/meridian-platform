import { PLUGINS_PACKAGE } from './package-info';

describe('PLUGINS_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(PLUGINS_PACKAGE.name).toBe('@meridian/plugins');
    expect(PLUGINS_PACKAGE.dependsOn).toEqual([
      '@meridian/core',
      '@meridian/ui',
      '@meridian/actions',
      '@meridian/windows',
      '@meridian/dialogs',
    ]);
  });
});
