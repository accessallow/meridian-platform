import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { orbitModule } from './orbit-module';

describe('orbitModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(orbitModule, packageJson);
  });
});
