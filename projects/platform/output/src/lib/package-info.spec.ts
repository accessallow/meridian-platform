import { OUTPUT_PACKAGE } from './package-info';

describe('OUTPUT_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(OUTPUT_PACKAGE.name).toBe('@meridian/output');
    expect(OUTPUT_PACKAGE.dependsOn).toEqual([
      '@meridian/core',
      '@meridian/ui',
      '@meridian/actions',
      '@meridian/windows',
    ]);
  });
});
