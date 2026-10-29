import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { resourcesModule } from './resources-module';

describe('resourcesModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(resourcesModule, packageJson);
  });
});
