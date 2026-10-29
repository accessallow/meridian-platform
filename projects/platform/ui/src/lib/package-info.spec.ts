import { UI_PACKAGE } from './package-info';

describe('UI_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(UI_PACKAGE.name).toBe('@meridian/ui');
    expect(UI_PACKAGE.dependsOn).toEqual(['@meridian/core']);
  });
});
