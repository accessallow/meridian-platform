import { Component, inject, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createTestPlatform } from '@meridian/testing';
import { defineModule } from '../module/module-descriptor';
import { DefaultLookup } from '../module/default-lookup';
import { AbstractLookup, InstanceContent } from './instance-content';
import { capability } from './lookup';
import { defaultLookup, injectLookup, lookupSignal, provideFromLookup } from './lookup-inject';

interface Clock {
  readonly name: string;
}
const Clock = capability<Clock>('test.Clock');
const CLOCK = new InjectionToken<Clock>('CLOCK');

const clockModule = (
  name: string,
  extra: { enabledByDefault?: boolean; supersedes?: string[] } = {},
) =>
  defineModule({
    id: `test.clock.${name}`,
    displayName: name,
    version: '1.0.0',
    ...(extra.enabledByDefault === false ? { enabledByDefault: false } : {}),
    services: [
      {
        id: `clock.${name}`,
        token: Clock,
        useValue: { name },
        ...(extra.supersedes ? { supersedes: extra.supersedes } : {}),
      },
    ],
  });

describe('lookup injection helpers', () => {
  it('defaultLookup() returns the platform default lookup', async () => {
    const test = await createTestPlatform();
    expect(TestBed.runInInjectionContext(defaultLookup)).toBe(test.inject(DefaultLookup));
  });

  it('injectLookup() returns a service or throws a helpful error', async () => {
    await createTestPlatform({ modules: [clockModule('system')] });
    expect(TestBed.runInInjectionContext(() => injectLookup(Clock)).name).toBe('system');
    const Missing = capability<Clock>('test.Missing');
    expect(() => TestBed.runInInjectionContext(() => injectLookup(Missing))).toThrow(
      'No enabled module provides test.Missing in the lookup.',
    );
    expect(
      TestBed.runInInjectionContext(() => injectLookup(Missing, { optional: true })),
    ).toBeNull();
  });

  it('injectLookup() and lookupSignal() can query a given lookup outside injection contexts', () => {
    const content = new InstanceContent();
    const lookup = new AbstractLookup(content);
    const clock = lookupSignal(Clock, lookup);
    expect(injectLookup(Clock, { lookup, optional: true })).toBeNull();
    const local = { name: 'local' };
    content.add(local, Clock);
    expect(injectLookup(Clock, { lookup })).toBe(local);
    expect(clock()).toBe(local);
  });

  it('lookupSignal() follows a service replaced at runtime', async () => {
    const { modules } = await createTestPlatform({
      modules: [
        clockModule('system'),
        clockModule('atomic', { enabledByDefault: false, supersedes: ['clock.system'] }),
      ],
    });
    const clock = TestBed.runInInjectionContext(() => lookupSignal(Clock));
    expect(clock()?.name).toBe('system');
    await modules.enable('test.clock.atomic');
    expect(clock()?.name).toBe('atomic');
  });

  it('provideFromLookup() lets components inject a lookup service', async () => {
    @Component({ template: '{{ clock.name }}', providers: [provideFromLookup(CLOCK, Clock)] })
    class ClockView {
      readonly clock = inject(CLOCK);
    }
    await createTestPlatform({ modules: [clockModule('system')] });
    const fixture = TestBed.createComponent(ClockView);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toBe('system');
  });
});
