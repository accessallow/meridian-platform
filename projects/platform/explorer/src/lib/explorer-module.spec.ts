import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { explorerModule } from './explorer-module';

describe('explorerModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(explorerModule, packageJson);
  });
});
