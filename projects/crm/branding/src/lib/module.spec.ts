import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { crmBrandingModule } from './branding-module';

describe('crmBrandingModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(crmBrandingModule, packageJson);
  });
});
