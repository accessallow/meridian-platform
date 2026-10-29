import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { crmEditorModule } from './editor-module';

describe('crmEditorModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(crmEditorModule, packageJson);
  });
});
