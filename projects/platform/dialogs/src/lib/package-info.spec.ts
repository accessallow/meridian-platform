import { DIALOGS_PACKAGE } from './package-info';

describe('DIALOGS_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(DIALOGS_PACKAGE.name).toBe('@meridian/dialogs');
    expect(DIALOGS_PACKAGE.dependsOn).toEqual(['@meridian/core', '@meridian/ui']);
  });
});
