import { defineModule } from '@meridian/core';
import {
  descriptorMismatches,
  expectDescriptorMatchesPackage,
  moduleIdOf,
} from './descriptor-check';

const manifest = {
  name: '@meridian/widgets',
  version: '1.2.0',
  peerDependencies: { '@angular/core': '~22.2.0', '@meridian/core': '^1.0.0' },
  dependencies: { tslib: '^2.3.0', '@crm/model': '^2.0.0' },
};

describe('moduleIdOf', () => {
  it('maps scoped package names to module ids', () => {
    expect(moduleIdOf('@meridian/core')).toBe('meridian.core');
    expect(moduleIdOf('@crm/data-memory')).toBe('crm.data.memory');
    expect(moduleIdOf('plain')).toBe('plain');
  });
});

describe('descriptorMismatches', () => {
  it('accepts a descriptor that agrees with its package', () => {
    const descriptor = defineModule({
      id: 'meridian.widgets',
      displayName: 'Widgets',
      version: '1.2.0',
      dependencies: { 'meridian.core': '^1.0.0', 'crm.model': '^2.0.0' },
    });
    expect(descriptorMismatches(descriptor, manifest)).toEqual([]);
    expect(() => {
      expectDescriptorMatchesPackage(descriptor, manifest);
    }).not.toThrow();
  });

  it('checks the packages of every application scope', () => {
    const descriptor = defineModule({ id: 'mc.studio', displayName: 'Studio', version: '1.0.0' });
    const dependencies = { '@crm/model': '^1.0.0', '@mc/branding': '^1.0.0', '@other/x': '^1.0.0' };
    expect(
      descriptorMismatches(descriptor, { name: '@mc/studio', version: '1.0.0', dependencies }),
    ).toEqual([
      'package.json depends on "crm.model" ^1.0.0, the descriptor does not',
      'package.json depends on "mc.branding" ^1.0.0, the descriptor does not',
    ]);
  });

  it('reports every difference', () => {
    const descriptor = defineModule({
      id: 'meridian.gadgets',
      displayName: 'Gadgets',
      version: '1.0.0',
      dependencies: { 'meridian.core': '^0.9.0', 'meridian.ui': '^1.0.0' },
    });
    expect(descriptorMismatches(descriptor, manifest)).toEqual([
      'id is "meridian.gadgets" but package @meridian/widgets implies "meridian.widgets"',
      'version is 1.0.0 but package.json has 1.2.0',
      'package.json depends on "crm.model" ^2.0.0, the descriptor does not',
      '"meridian.core" is ^0.9.0 in the descriptor but ^1.0.0 in package.json',
      'the descriptor depends on "meridian.ui" ^1.0.0, package.json does not',
    ]);
    expect(() => {
      expectDescriptorMatchesPackage(descriptor, manifest);
    }).toThrow(/does not match @meridian\/widgets\/package\.json/);
  });
});
