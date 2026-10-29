import { SHELL_PACKAGE } from './package-info';

describe('SHELL_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(SHELL_PACKAGE.name).toBe('@meridian/shell');
    expect(SHELL_PACKAGE.dependsOn).toEqual([
      '@meridian/core',
      '@meridian/ui',
      '@meridian/actions',
      '@meridian/windows',
      '@meridian/dialogs',
      '@meridian/progress',
      '@meridian/notifications',
    ]);
  });
});
