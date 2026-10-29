import { EXPLORER_PACKAGE } from './package-info';

describe('EXPLORER_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(EXPLORER_PACKAGE.name).toBe('@meridian/explorer');
    expect(EXPLORER_PACKAGE.dependsOn).toEqual([
      '@meridian/core',
      '@meridian/ui',
      '@meridian/actions',
      '@meridian/nodes',
      '@meridian/windows',
    ]);
  });
});
