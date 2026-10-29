import { defineModule } from './module-descriptor';

describe('defineModule', () => {
  it('returns a valid descriptor unchanged', () => {
    const descriptor = {
      id: 'com.acme.crm.explorer',
      displayName: 'Explorer',
      version: '1.2.3-beta.1',
    };
    expect(defineModule(descriptor)).toBe(descriptor);
    expect(
      defineModule({ id: 'crm.reports.navigator-bridge_2', displayName: 'x', version: '0.0.1' }).id,
    ).toBe('crm.reports.navigator-bridge_2');
  });

  it.each(['', '1abc', 'crm..explorer', 'crm.', '.crm', 'crm explorer', 'crm/explorer'])(
    'rejects the id %j',
    (id) => {
      expect(() => defineModule({ id, displayName: 'x', version: '1.0.0' })).toThrow(
        /Invalid module id/,
      );
    },
  );

  it('rejects an invalid version', () => {
    expect(() => defineModule({ id: 'a.b', displayName: 'x', version: '1.0' })).toThrow(
      'Module "a.b" has an invalid version "1.0". Use semver, e.g. "1.0.0".',
    );
  });
});
