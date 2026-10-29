import { TESTING_PACKAGE } from './package-info';

describe('TESTING_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(TESTING_PACKAGE.name).toBe('@meridian/testing');
    expect(TESTING_PACKAGE.dependsOn).toEqual(['@meridian/core']);
  });
});
