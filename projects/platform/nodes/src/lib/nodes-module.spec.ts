import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { nodesModule } from './nodes-module';

describe('nodesModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(nodesModule, packageJson);
  });
});
