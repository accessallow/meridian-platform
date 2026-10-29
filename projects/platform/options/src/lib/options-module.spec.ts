import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { optionsModule } from './options-module';

describe('optionsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(optionsModule, packageJson);
  });
});
