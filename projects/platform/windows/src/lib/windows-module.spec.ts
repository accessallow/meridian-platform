import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { windowsModule } from './windows-module';

describe('windowsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(windowsModule, packageJson);
  });
});
