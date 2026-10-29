import { RESOURCES_PACKAGE } from './package-info';

describe('RESOURCES_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(RESOURCES_PACKAGE.name).toBe('@meridian/resources');
    expect(RESOURCES_PACKAGE.dependsOn).toEqual([
      '@meridian/core',
      '@meridian/actions',
      '@meridian/nodes',
      '@meridian/windows',
    ]);
  });
});
