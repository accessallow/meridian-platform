import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { dataRestModule } from './rest-repository';

describe('dataRestModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(dataRestModule, packageJson);
  });
});
