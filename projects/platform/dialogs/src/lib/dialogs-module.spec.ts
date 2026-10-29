import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { dialogsModule } from './dialogs-module';

describe('dialogsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(dialogsModule, packageJson);
  });
});
