import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { actionsModule } from './actions-module';

describe('actionsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(actionsModule, packageJson);
  });
});
