import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { outputModule } from './output-module';

describe('outputModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(outputModule, packageJson);
  });
});
