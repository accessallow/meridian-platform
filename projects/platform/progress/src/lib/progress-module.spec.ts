import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { progressModule } from './progress-module';

describe('progressModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(progressModule, packageJson);
  });
});
