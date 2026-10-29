import { ACTIONS_PACKAGE } from './package-info';

describe('ACTIONS_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(ACTIONS_PACKAGE.name).toBe('@meridian/actions');
    expect(ACTIONS_PACKAGE.dependsOn).toEqual(['@meridian/core', '@meridian/ui']);
  });
});
