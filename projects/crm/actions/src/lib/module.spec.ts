import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { crmActionsModule } from './actions-module';

describe('crmActionsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(crmActionsModule, packageJson);
  });
});
