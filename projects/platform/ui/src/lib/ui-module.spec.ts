import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { BUILTIN_ICONS } from './icons/builtin-icons';
import { uiModule } from './ui-module';

describe('uiModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(uiModule, packageJson);
  });

  it('contributes every built-in icon to the Icons folder', () => {
    expect(uiModule.layer?.['Icons']?.map((e) => e.id)).toEqual(Object.keys(BUILTIN_ICONS));
  });
});
