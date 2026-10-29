import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { modelModule } from './model-module';

describe('modelModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(modelModule, packageJson);
  });
});
