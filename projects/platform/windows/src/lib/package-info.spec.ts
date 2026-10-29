import { WINDOWS_PACKAGE } from './package-info';

describe('WINDOWS_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(WINDOWS_PACKAGE.name).toBe('@meridian/windows');
    expect(WINDOWS_PACKAGE.dependsOn).toEqual([
      '@meridian/core',
      '@meridian/ui',
      '@meridian/actions',
    ]);
  });
});
