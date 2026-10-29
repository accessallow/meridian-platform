import { capability, defineModule, MeridianPlatform } from '@meridian/core';
import { createTestPlatform } from './test-platform';

interface Greeter {
  greet(name: string): string;
}
const Greeter = capability<Greeter>('test.Greeter');

const greeterModule = defineModule({
  id: 'test.greeter',
  displayName: 'Greeter',
  version: '1.0.0',
  services: [{ token: Greeter, useValue: { greet: (name: string) => `Hello, ${name}` } }],
});

describe('createTestPlatform', () => {
  it('boots the given modules and exposes their services', async () => {
    const { lookup, modules, report } = await createTestPlatform({ modules: [greeterModule] });

    expect(report?.enabled).toEqual(['test.greeter']);
    expect(modules.isEnabled('test.greeter')).toBe(true);
    expect(lookup.lookup(Greeter)?.greet('Ada')).toBe('Hello, Ada');
  });

  it('can leave the platform unstarted', async () => {
    const { platform, report } = await createTestPlatform({ start: false });

    expect(report).toBeNull();
    expect(platform.started()).toBe(false);
  });

  it('records logs without printing them and injects from the platform injector', async () => {
    const test = await createTestPlatform({ showing: true });

    expect(test.inject(MeridianPlatform)).toBe(test.platform);
    expect(test.platform.showing()).toBe(true);
    expect(test.log.records().some((r) => r.message.startsWith('Started 0 module(s)'))).toBe(true);
  });
});
