import { expectDescriptorMatchesPackage } from '@meridian/testing';
import packageJson from '../../package.json';
import { notificationsModule } from './notifications-module';

describe('notificationsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(notificationsModule, packageJson);
  });
});
