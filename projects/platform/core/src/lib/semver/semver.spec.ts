import { compareVersions, isValidRange, parseVersion, satisfies } from './semver';

describe('parseVersion', () => {
  it('parses versions with prerelease and build metadata', () => {
    expect(parseVersion('1.2.3')).toEqual({ major: 1, minor: 2, patch: 3, prerelease: [] });
    expect(parseVersion('v1.2.3-beta.2+build.7')).toEqual({
      major: 1,
      minor: 2,
      patch: 3,
      prerelease: ['beta', 2],
    });
  });

  it.each(['1.2', '1', 'x', '1.2.3.4', 'one', '', '1.2.-3'])('rejects %j', (text) => {
    expect(parseVersion(text)).toBeNull();
  });
});

describe('compareVersions', () => {
  const sorted = [
    '0.9.9',
    '1.0.0-alpha',
    '1.0.0-alpha.1',
    '1.0.0-alpha.beta',
    '1.0.0-beta',
    '1.0.0-beta.2',
    '1.0.0-beta.11',
    '1.0.0-rc.1',
    '1.0.0',
    '1.0.1',
    '1.1.0',
    '2.0.0',
  ];

  it('orders by semver precedence', () => {
    const parsed = [...sorted]
      .reverse()
      .map((v) => parseVersion(v))
      .filter((v) => v !== null);
    parsed.sort(compareVersions);
    expect(
      parsed.map(
        (v) =>
          `${String(v.major)}.${String(v.minor)}.${String(v.patch)}${v.prerelease.length ? `-${v.prerelease.join('.')}` : ''}`,
      ),
    ).toEqual(sorted);
  });

  it('treats equal versions as equal', () => {
    const a = parseVersion('1.2.3-rc.1');
    const b = parseVersion('1.2.3-rc.1+other');
    expect(a && b && compareVersions(a, b)).toBe(0);
  });
});

describe('satisfies', () => {
  it.each([
    ['1.2.3', '1.2.3', true],
    ['1.2.4', '1.2.3', false],
    ['1.2.3', '=1.2.3', true],
    ['1.2.9', '1.2', true],
    ['1.3.0', '1.2', false],
    ['1.9.9', '1', true],
    ['2.0.0', '1.x', false],
    ['5.0.0', '*', true],
    ['5.0.0', '', true],
    ['5.0.0', 'x', true],
    ['1.2.3', '^1.2.3', true],
    ['1.9.0', '^1.2.3', true],
    ['2.0.0', '^1.2.3', false],
    ['1.2.2', '^1.2.3', false],
    ['0.2.5', '^0.2.3', true],
    ['0.3.0', '^0.2.3', false],
    ['0.0.3', '^0.0.3', true],
    ['0.0.4', '^0.0.3', false],
    ['0.9.0', '^0', true],
    ['1.0.0', '^0', false],
    ['0.0.9', '^0.0', true],
    ['0.1.0', '^0.0', false],
    ['1.5.0', '^1.2', true],
    ['0.1.5', '^0.1', true],
    ['0.2.0', '^0.1', false],
    ['1.2.9', '~1.2.3', true],
    ['1.3.0', '~1.2.3', false],
    ['1.2.0', '~1.2', true],
    ['1.9.0', '~1', true],
    ['2.0.0', '~1', false],
    ['1.3.0', '>1.2', true],
    ['1.2.9', '>1.2', false],
    ['1.2.4', '>1.2.3', true],
    ['1.2.3', '>1.2.3', false],
    ['1.2.3', '>=1.2.3', true],
    ['1.2.0', '>=1.2', true],
    ['1.2.2', '<1.2.3', true],
    ['1.2.0', '<1.2', false],
    ['1.2.9', '<=1.2', true],
    ['1.3.0', '<=1.2', false],
    ['1.2.3', '<=1.2.3', true],
    ['1.5.0', '>=1.2.0 <2.0.0', true],
    ['2.0.0', '>=1.2.0 <2.0.0', false],
    ['1.5.0', '>= 1.2.0 < 2.0.0', true],
    ['3.1.0', '^1.0.0 || ^3.0.0', true],
    ['2.1.0', '^1.0.0 || ^3.0.0', false],
    ['1.5.0', '1.2.3 - 2.0.0', true],
    ['2.0.1', '1.2.3 - 2.0.0', false],
    ['2.3.9', '1.2.3 - 2.3', true],
    ['2.4.0', '1.2.3 - 2.3', false],
    ['1.0.0-beta.1', '>=1.0.0-alpha', true],
    ['1.0.0-alpha', '>=1.0.0-beta', false],
  ])('%s satisfies %j: %s', (version, range, expected) => {
    expect(satisfies(version, range)).toBe(expected);
  });

  it('never satisfies with invalid input', () => {
    expect(satisfies('nope', '^1.0.0')).toBe(false);
    expect(satisfies('1.0.0', '^one')).toBe(false);
  });
});

describe('isValidRange', () => {
  it.each(['^1.2.3', '~1', '1.x', '*', '>=1 <2', '1 - 2', '^1 || ^2', ''])(
    'accepts %j',
    (range) => {
      expect(isValidRange(range)).toBe(true);
    },
  );

  it.each(['^one', '>*', '<x', '1.2.3 - nope', '^1 || bad', 'foo bar'])('rejects %j', (range) => {
    expect(isValidRange(range)).toBe(false);
  });
});
