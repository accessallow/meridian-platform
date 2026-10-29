import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { dataMemoryModule } from './memory-repository';

describe('dataMemoryModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(dataMemoryModule, packageJson);
  });
});
