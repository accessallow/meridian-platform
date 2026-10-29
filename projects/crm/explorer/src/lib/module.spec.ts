import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { crmExplorerModule } from './explorer-module';

describe('crmExplorerModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(crmExplorerModule, packageJson);
  });
});
