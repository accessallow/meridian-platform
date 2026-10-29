import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { pluginsModule } from './plugins-module';

describe('pluginsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(pluginsModule, packageJson);
  });
});
