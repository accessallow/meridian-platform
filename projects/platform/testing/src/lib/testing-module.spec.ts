import packageJson from '../../package.json';
import { expectDescriptorMatchesPackage } from './descriptor-check';
import { testingModule } from './testing-module';

describe('testingModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(testingModule, packageJson);
  });
});
