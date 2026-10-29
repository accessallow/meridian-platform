import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { coreModule } from './core-module';

describe('coreModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(coreModule, packageJson);
  });
});
