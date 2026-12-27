import { Command, TelemetryPoint } from '@mc/model';
import { tokenize } from './highlighter';
import {
  describeStep,
  holds,
  parseProcedure,
  withLine,
  withLineAfter,
  withLinesSwapped,
  withoutLine,
} from './procedure';

const points: TelemetryPoint[] = [
  { id: 'power.charge', name: 'Battery charge', subsystem: 'Power', unit: '%', decimals: 1 },
  {
    id: 'thermal.heater',
    name: 'Battery heater',
    subsystem: 'Thermal',
    unit: '',
    decimals: 0,
    states: ['Off', 'On'],
  },
];
const commands: Command[] = [{ id: 'system.ping', name: 'Ping', description: '' }];
const parse = (...lines: string[]) => parseProcedure(lines.join('\n'), { points, commands });

describe('parseProcedure', () => {
  it('reads one step from each line, and knows which line', () => {
    const { title, steps, problems } = parse(
      'title Recovery',
      '# A comment',
      '',
      'note Look out',
      '  check power.charge<70',
      'wait contact',
      'WAIT 1.5 min',
      'confirm Go?',
      'send system.ping',
      'verify thermal.heater = off within 90 s',
    );
    expect([title, problems]).toEqual(['Recovery', []]);
    expect(steps.map((s) => [s.line, describeStep(s)])).toEqual([
      [3, 'Look out'],
      [4, 'Check that Battery charge is below 70.0 %'],
      [5, 'Wait for contact with a ground station'],
      [6, 'Wait for 1.5 min'],
      [7, 'Go?'],
      [8, 'Send “Ping”'],
      [9, 'Verify that Battery heater is Off within 1.5 min'],
    ]);
    expect(steps[6]?.action).toMatchObject({ kind: 'verify', within: 90_000 });
  });

  it.each([
    ['note', 'Say what the operator should read.'],
    ['confirm', 'Say what the operator should read.'],
    ['send heater.explode', 'There is no command “heater.explode”. Known: system.ping.'],
    ['wait a while', 'Write “contact”, or a time such as “30 s” or “2 min”.'],
    ['check', 'Compare a telemetry point with a value, as in “power.charge < 70”.'],
    ['check power.magic > 1', 'There is no telemetry point “power.magic”.'],
    ['check power.charge > full', 'Battery charge is compared with a number.'],
    ['check thermal.heater = warm', 'Battery heater is compared with Off or On.'],
    ['verify power.charge > 1', 'Say how long to wait, as in “power.charge > 60 within 10 min”.'],
    ['verify power.magic > 1 within 1 s', 'There is no telemetry point “power.magic”.'],
  ])('says what is wrong with “%s”', (line, problem) => {
    const [step] = parse(line).steps;
    expect(step?.problem).toBe(problem);
    expect(step?.action).toBeNull();
    expect(step && describeStep(step)).toBe(step?.argument);
  });

  it('reads the screen it asks for, and says when there is none of that name', () => {
    const read = (text: string) =>
      parseProcedure(text, { points, commands, screens: ['downlink', 'power'] });
    expect(read('title T\nscreen power\nnote a')).toMatchObject({ screen: 'power', problems: [] });
    expect(read('note a').screen).toBeNull();
    expect(read('note a\nscreen radar').problems).toEqual([
      { line: 1, problem: 'There is no screen “radar”. Known: downlink, power.' },
    ]);
    expect(parse('screen power').problems[0]?.problem).toContain('Known: none.');
  });

  it('writes a time in minutes only where that is short', () => {
    expect(parse('wait 70 s', 'wait 120 s').steps.map(describeStep)).toEqual([
      'Wait for 70 s',
      'Wait for 2 min',
    ]);
  });

  it('reports lines that are no step', () => {
    expect(parse('launch now').problems).toEqual([
      {
        line: 0,
        problem:
          'Line 1 begins with “launch”. A step begins with note, check, wait, confirm, send, verify.',
      },
    ]);
  });
});

describe('holds', () => {
  it.each([
    ['<', false, true],
    ['<=', true, true],
    ['>', false, false],
    ['>=', true, false],
    ['=', true, false],
  ] as const)('compares with %s', (operator, same, less) => {
    const [point] = points;
    if (!point) throw new Error('no point');
    expect(holds({ point, operator, value: 5 }, 5)).toBe(same);
    expect(holds({ point, operator, value: 5 }, 4)).toBe(less);
    expect(holds({ point, operator, value: 5 }, NaN)).toBe(false);
  });
});

describe('editing the text', () => {
  const text = 'note a\n# why\nnote b\n';

  it('changes only the lines it is about', () => {
    expect(withLine(text, 2, 'note c')).toBe('note a\n# why\nnote c\n');
    expect(withoutLine(text, 0)).toBe('# why\nnote b\n');
    expect(withLinesSwapped(text, 0, 2)).toBe('note b\n# why\nnote a\n');
    expect(withLineAfter(text, 0, 'note c')).toBe('note a\nnote c\n# why\nnote b\n');
    expect(withLineAfter(text, null, 'note c')).toBe('note a\n# why\nnote b\nnote c\n');
    expect(withLineAfter('note a', null, 'note c')).toBe('note a\nnote c');
    expect(withLineAfter('', null, 'note c')).toBe('note c\n');
  });
});

describe('tokenize', () => {
  it('colours comments, words, points, operators and numbers', () => {
    const text = 'title T\n# c\nverify power.charge > 60 within 10 min\nnote 5 < 6\nother 3\nnote';
    const seen = tokenize(text).map((t) => [text.slice(t.start, t.end), t.kind]);
    expect(seen).toEqual([
      ['title T', 'heading'],
      ['# c', 'comment'],
      ['verify', 'keyword'],
      ['power.charge', 'name'],
      ['>', 'punctuation'],
      ['60', 'number'],
      ['within', 'keyword'],
      ['10', 'number'],
      ['min', 'keyword'],
      ['note', 'keyword'],
      [' 5 < 6', 'string'],
      ['note', 'keyword'],
    ]);
  });
});
