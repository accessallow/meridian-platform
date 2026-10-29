import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { crmNavigatorModule } from './navigator-module';

describe('crmNavigatorModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(crmNavigatorModule, packageJson);
  });
});
