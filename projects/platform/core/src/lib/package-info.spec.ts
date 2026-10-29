import { CORE_PACKAGE } from './package-info';

describe('CORE_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(CORE_PACKAGE.name).toBe('@meridian/core');
    expect(CORE_PACKAGE.dependsOn).toEqual([]);
  });
});
