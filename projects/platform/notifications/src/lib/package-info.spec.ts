import { NOTIFICATIONS_PACKAGE } from './package-info';

describe('NOTIFICATIONS_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(NOTIFICATIONS_PACKAGE.name).toBe('@meridian/notifications');
    expect(NOTIFICATIONS_PACKAGE.dependsOn).toEqual([
      '@meridian/core',
      '@meridian/ui',
      '@meridian/actions',
    ]);
  });
});
