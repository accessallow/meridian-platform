import { PROGRESS_PACKAGE } from './package-info';

describe('PROGRESS_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(PROGRESS_PACKAGE.name).toBe('@meridian/progress');
    expect(PROGRESS_PACKAGE.dependsOn).toEqual(['@meridian/core', '@meridian/ui']);
  });
});
