import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { uiModule } from './ui-module';

describe('uiModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(uiModule, packageJson);
  });
});
