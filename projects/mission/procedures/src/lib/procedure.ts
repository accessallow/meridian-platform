import { Command, formatValue, TelemetryPoint } from '@mc/model';

/** The MIME type of procedure files. */
export const PROCEDURE_MIME_TYPE = 'text/x-mission-procedure';
export const PROCEDURE_EXTENSION = 'procedure';

/** The words a step can begin with. */
export const STEP_KINDS = ['note', 'check', 'wait', 'confirm', 'send', 'verify'] as const;
export type StepKind = (typeof STEP_KINDS)[number];

const OPERATORS = ['<', '<=', '>', '>=', '='] as const;
type Operator = (typeof OPERATORS)[number];

/** A telemetry point compared with a value. */
export interface Comparison {
  readonly point: TelemetryPoint;
  readonly operator: Operator;
  readonly value: number;
}

/** What a step does, once its line has been understood. */
export type StepAction =
  | { readonly kind: 'note' }
  | { readonly kind: 'confirm' }
  | { readonly kind: 'check'; readonly comparison: Comparison }
  | { readonly kind: 'verify'; readonly comparison: Comparison; readonly within: number }
  | { readonly kind: 'wait'; readonly duration: number | 'contact' }
  | { readonly kind: 'send'; readonly command: Command };

/** One step: a line of the file. */
export interface Step {
  /** Counted from 0. */
  readonly line: number;
  readonly kind: StepKind;
  /** What follows the first word. */
  readonly argument: string;
  /** `null` when {@link problem} says what is wrong with the line. */
  readonly action: StepAction | null;
  readonly problem: string | null;
}

/** A procedure as read from its text. */
export interface Procedure {
  readonly title: string | null;
  /** The operating screen it is watched on, by its id. */
  readonly screen: string | null;
  readonly steps: readonly Step[];
  /** Lines that are no step, with what is wrong. */
  readonly problems: readonly { readonly line: number; readonly problem: string }[];
}

/** What a procedure can speak of: it depends on the fleet that is connected. */
export interface Terms {
  readonly points: readonly TelemetryPoint[];
  readonly commands: readonly Command[];
  /** The ids of the operating screens. */
  readonly screens?: readonly string[];
}

type Understood = StepAction | string;

/** Example arguments, for new steps and for messages. */
export const EXAMPLES: Readonly<Record<StepKind, string>> = {
  note: 'What the operator should know',
  check: 'power.charge < 70',
  wait: 'contact',
  confirm: 'Go for the next step?',
  send: 'system.ping',
  verify: 'power.charge > 60 within 10 min',
};

/**
 * Reads a procedure. Each line is one step: a word that says what to do, and what follows it.
 * Empty lines and lines that begin with `#` are comments. `title` and `screen` are about the whole.
 */
export function parseProcedure(text: string, terms: Terms): Procedure {
  const steps: Step[] = [];
  const problems: { line: number; problem: string }[] = [];
  let title: string | null = null;
  let screen: string | null = null;
  text.split('\n').forEach((raw, line) => {
    const content = raw.trim();
    if (content === '' || content.startsWith('#')) return;
    const [, word = '', argument = ''] = /^(\S+)\s*(.*)$/.exec(content) ?? [];
    const kind = STEP_KINDS.find((k) => k === word.toLowerCase());
    if (word.toLowerCase() === 'title') {
      title = argument || null;
    } else if (word.toLowerCase() === 'screen') {
      screen = argument;
      const known = terms.screens ?? [];
      if (!known.includes(argument)) {
        problems.push({
          line,
          problem: `There is no screen “${argument}”. Known: ${known.join(', ') || 'none'}.`,
        });
      }
    } else if (kind) {
      const understood = understand(kind, argument, terms);
      const failed = typeof understood === 'string';
      steps.push({
        line,
        kind,
        argument,
        action: failed ? null : understood,
        problem: failed ? understood : null,
      });
    } else {
      problems.push({
        line,
        problem: `Line ${String(line + 1)} begins with “${word}”. A step begins with ${STEP_KINDS.join(', ')}.`,
      });
    }
  });
  return { title, screen, steps, problems };
}

function understand(kind: StepKind, argument: string, terms: Terms): Understood {
  switch (kind) {
    case 'note':
    case 'confirm':
      return argument ? { kind } : 'Say what the operator should read.';
    case 'send': {
      const command = terms.commands.find((c) => c.id === argument);
      return command
        ? { kind, command }
        : `There is no command “${argument}”. Known: ${terms.commands.map((c) => c.id).join(', ')}.`;
    }
    case 'wait': {
      const duration = argument === 'contact' ? 'contact' : durationOf(argument);
      return duration === null
        ? 'Write “contact”, or a time such as “30 s” or “2 min”.'
        : { kind, duration };
    }
    case 'check': {
      const comparison = comparisonOf(argument, terms);
      return typeof comparison === 'string' ? comparison : { kind, comparison };
    }
    case 'verify': {
      const [, left = '', time = ''] = /^(.*?)\s+within\s+(.*)$/.exec(argument) ?? [];
      const within = durationOf(time);
      if (within === null) return `Say how long to wait, as in “${EXAMPLES.verify}”.`;
      const comparison = comparisonOf(left, terms);
      return typeof comparison === 'string' ? comparison : { kind, comparison, within };
    }
  }
}

/** Milliseconds from `30 s` or `2 min`, or `null`. */
function durationOf(text: string): number | null {
  const [, amount, unit] = /^(\d+(?:\.\d+)?)\s*(s|min)$/.exec(text.trim()) ?? [];
  if (amount === undefined) return null;
  return Number(amount) * (unit === 's' ? 1000 : 60_000);
}

function comparisonOf(text: string, { points }: Terms): Comparison | string {
  const [, id = '', sign = '', wanted = ''] =
    /^(\S+)\s*(<=|>=|<|>|=)\s*(\S+)$/.exec(text.trim()) ?? [];
  if (!id) return `Compare a telemetry point with a value, as in “${EXAMPLES.check}”.`;
  const point = points.find((p) => p.id === id);
  if (!point) return `There is no telemetry point “${id}”.`;
  const state = point.states?.findIndex((s) => s.toLowerCase() === wanted.toLowerCase()) ?? -1;
  const value = state >= 0 ? state : Number(wanted);
  if (Number.isNaN(value)) {
    return `${point.name} is compared with ${point.states ? point.states.join(' or ') : 'a number'}.`;
  }
  const operator = OPERATORS.find((o) => o === sign) ?? '=';
  return { point, operator, value };
}

/** Whether a value meets a comparison. A missing value never does. */
export function holds({ operator, value: limit }: Comparison, value: number): boolean {
  switch (operator) {
    case '<':
      return value < limit;
    case '<=':
      return value <= limit;
    case '>':
      return value > limit;
    case '>=':
      return value >= limit;
    case '=':
      return value === limit;
  }
}

const WORDS: Readonly<Record<Operator, string>> = {
  '<': 'below',
  '<=': 'at most',
  '>': 'above',
  '>=': 'at least',
  '=': '',
};

function compared({ point, operator, value }: Comparison): string {
  return [point.name, 'is', WORDS[operator], formatValue(point, value)].filter(Boolean).join(' ');
}

function lasting(milliseconds: number): string {
  const seconds = milliseconds / 1000;
  return seconds < 60 || seconds % 30 !== 0
    ? `${String(seconds)} s`
    : `${String(seconds / 60)} min`;
}

/** What a step does, as a sentence for the operator. */
export function describeStep(step: Step): string {
  const { action } = step;
  if (!action) return step.argument;
  switch (action.kind) {
    case 'note':
    case 'confirm':
      return step.argument;
    case 'check':
      return `Check that ${compared(action.comparison)}`;
    case 'verify':
      return `Verify that ${compared(action.comparison)} within ${lasting(action.within)}`;
    case 'wait':
      return action.duration === 'contact'
        ? 'Wait for contact with a ground station'
        : `Wait for ${lasting(action.duration)}`;
    case 'send':
      return `Send “${action.command.name}”`;
  }
}

/** The text with line `line` replaced. */
export function withLine(text: string, line: number, content: string): string {
  return text
    .split('\n')
    .map((old, i) => (i === line ? content : old))
    .join('\n');
}

/** The text with a new line after `line`, or at the end for `null`. */
export function withLineAfter(text: string, line: number | null, content: string): string {
  const lines = text.split('\n');
  // A file ends with a line break: the new line goes before the empty rest.
  const end = lines.at(-1) === '' ? lines.length - 1 : lines.length;
  lines.splice(line === null ? end : line + 1, 0, content);
  return lines.join('\n');
}

/** The text without line `line`. */
export function withoutLine(text: string, line: number): string {
  return text
    .split('\n')
    .filter((_, i) => i !== line)
    .join('\n');
}

/** The text with two lines exchanged. Comments between them stay where they are. */
export function withLinesSwapped(text: string, a: number, b: number): string {
  const lines = text.split('\n');
  const [first = '', second = ''] = [lines[a], lines[b]];
  return withLine(withLine(text, a, second), b, first);
}
