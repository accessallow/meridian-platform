import { formatMessage, MessageFormatError } from './icu';

const en = (pattern: string, values: Record<string, unknown> = {}) =>
  formatMessage(pattern, values, 'en');

describe('formatMessage', () => {
  it('formats literal text and simple arguments', () => {
    expect(en('Hello')).toBe('Hello');
    expect(en('Hello, {name}!', { name: 'Ada' })).toBe('Hello, Ada!');
    expect(en('{ name }', { name: 'spaced' })).toBe('spaced');
    expect(en('[{missing}]')).toBe('[]');
    expect(en('{n}', { n: 1234.5 })).toBe('1,234.5');
    expect(en('{flag} {big}', { flag: true, big: 10n })).toBe('true 10');
    expect(en('{obj}', { obj: { a: 1 } })).toBe('{"a":1}');
    expect(en('[{fn}]', { fn: () => 1 })).toBe('[]');
    expect(en('{d}', { d: new Date(Date.UTC(2026, 9, 29, 12)) })).toMatch(/Oct 29, 2026/);
  });

  it('formats number, date and time arguments with styles', () => {
    expect(en('{n, number}', { n: 0.5 })).toBe('0.5');
    expect(en('{n, number, percent}', { n: 0.25 })).toBe('25%');
    expect(en('{n, number, integer}', { n: 3.7 })).toBe('4');
    expect(formatMessage('{n, number}', { n: 1234.5 }, 'de')).toBe('1.234,5');
    const when = Date.UTC(2026, 0, 15, 9, 30);
    expect(en('{d, date, short}', { d: when })).toMatch(/1\/15\/26/);
    expect(en('{d, date}', { d: new Date(when).toISOString() })).toMatch(/Jan 15, 2026/);
    expect(en('{d, time, short}', { d: when })).toMatch(/\d{1,2}:\d{2}/);
  });

  it('selects plural forms, exact matches first, with # and offset', () => {
    const files = '{count, plural, =0 {No files} one {# file} other {# files}}';
    expect(en(files, { count: 0 })).toBe('No files');
    expect(en(files, { count: 1 })).toBe('1 file');
    expect(en(files, { count: 1500 })).toBe('1,500 files');

    const others =
      '{n, plural, offset:1 =0 {nobody} =1 {only you} one {you and # other} other {you and # others}}';
    expect(en(others, { n: 1 })).toBe('only you');
    expect(en(others, { n: 2 })).toBe('you and 1 other');
    expect(en(others, { n: 4 })).toBe('you and 3 others');
  });

  it('uses the locale plural rules', () => {
    const pattern = '{n, plural, one {one} few {few} many {many} other {other}}';
    expect(formatMessage(pattern, { n: 3 }, 'pl')).toBe('few');
    expect(formatMessage(pattern, { n: 5 }, 'pl')).toBe('many');
    expect(formatMessage(pattern, { n: 5 }, 'en')).toBe('other');
  });

  it('selects ordinals', () => {
    const place = '{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}';
    expect([1, 2, 3, 4, 11, 22].map((n) => en(place, { n }))).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '22nd',
    ]);
  });

  it('selects by value, with other as fallback, and nests', () => {
    const pattern =
      '{gender, select, female {{n, plural, one {She has # order} other {She has # orders}}} male {He has {n} orders} other {They have # orders}}';
    expect(en(pattern, { gender: 'female', n: 1 })).toBe('She has 1 order');
    expect(en(pattern, { gender: 'male', n: 3 })).toBe('He has 3 orders');
    expect(en(pattern, { gender: 'x', n: 3 })).toBe('They have # orders');
  });

  it('keeps # literal outside plurals and inside nested selects of plurals', () => {
    expect(en('Item #{n}', { n: 4 })).toBe('Item #4');
    expect(en('{n, plural, other {{k, select, a {# a} other {# other}}}}', { n: 2, k: 'a' })).toBe(
      '2 a',
    );
  });

  it('supports apostrophe quoting', () => {
    expect(en("It''s {name}''s", { name: 'Ada' })).toBe("It's Ada's");
    expect(en("Don't")).toBe("Don't");
    expect(en("'{literal}' braces")).toBe('{literal} braces');
    expect(en("'{unterminated")).toBe('{unterminated');
    expect(en("{n, plural, other {'#' is # and '{x}'}}", { n: 2 })).toBe('# is 2 and {x}');
    expect(en("'{it''s}'")).toBe("{it's}");
  });

  it.each([
    ['{', 'missing argument name'],
    ['{}', 'missing argument name'],
    ['{n', 'expected ","'],
    ['{n, bogus}', 'unknown argument type "bogus"'],
    ['{n, plural, one {x}}', 'has no "other" option'],
    ['{n, plural, other {x}', 'expected "}"'],
    ['{n, plural, other x}', 'expected "{"'],
    ['{n, plural, offset:abc other {x}}', 'invalid offset'],
    ['{n, select, {x} other {y}}', 'missing selector'],
    ['{n, number', 'expected "}"'],
    ['text } more', 'unexpected "}"'],
  ])('rejects %j (%s)', (pattern, problem) => {
    expect(() => en(pattern, { n: 1 })).toThrow(MessageFormatError);
    expect(() => en(pattern, { n: 1 })).toThrow(problem);
  });
});
