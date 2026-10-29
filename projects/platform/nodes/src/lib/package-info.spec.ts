import { NODES_PACKAGE } from './package-info';

describe('NODES_PACKAGE', () => {
  it('names the package and the platform packages it builds on', () => {
    expect(NODES_PACKAGE.name).toBe('@meridian/nodes');
    expect(NODES_PACKAGE.dependsOn).toEqual(['@meridian/core', '@meridian/actions']);
  });
});
