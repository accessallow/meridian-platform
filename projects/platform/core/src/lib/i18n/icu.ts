/**
 * A compact ICU MessageFormat implementation: simple arguments, `number`, `date` and `time`
 * arguments, `plural` (with `=N` exact matches, `offset:` and `#`), `selectordinal` and `select`,
 * nested to any depth, and apostrophe quoting (`''` for a literal apostrophe, `'{'` for literal
 * braces). Plural categories and number and date formatting come from `Intl`.
 */

type Part = string | Argument | Choice | Pound;
interface Argument {
  readonly type: 'argument';
  readonly name: string;
  readonly format?: 'number' | 'date' | 'time';
  readonly style?: string;
}
interface Choice {
  readonly type: 'plural' | 'selectordinal' | 'select';
  readonly name: string;
  readonly offset: number;
  readonly options: Readonly<Record<string, readonly Part[]>>;
}
interface Pound {
  readonly type: 'pound';
}

/** Thrown for a malformed message pattern. */
export class MessageFormatError extends Error {
  override readonly name = 'MessageFormatError';
}

const parsed = new Map<string, readonly Part[]>();

/** Formats an ICU message `pattern` for `locale` with `values`. */
export function formatMessage(
  pattern: string,
  values: Readonly<Record<string, unknown>>,
  locale: string,
): string {
  let parts = parsed.get(pattern);
  if (!parts) {
    parts = new Parser(pattern).parse();
    parsed.set(pattern, parts);
  }
  return render(parts, values, locale, null);
}

class Parser {
  private i = 0;

  constructor(private readonly text: string) {}

  parse(): readonly Part[] {
    const parts = this.message(false);
    if (this.i < this.text.length) this.fail(`unexpected "${this.text.charAt(this.i)}"`);
    return parts;
  }

  /** Parses message text up to an unmatched `}` (not consumed) or the end. */
  private message(inPlural: boolean): Part[] {
    const parts: Part[] = [];
    let literal = '';
    const flush = () => {
      if (literal) parts.push(literal);
      literal = '';
    };
    while (this.i < this.text.length) {
      const ch = this.text.charAt(this.i);
      if (ch === '}') break;
      if (ch === '{') {
        flush();
        parts.push(this.argument(inPlural));
      } else if (ch === '#' && inPlural) {
        flush();
        parts.push({ type: 'pound' });
        this.i++;
      } else if (ch === "'") {
        literal += this.quoted(inPlural);
      } else {
        literal += ch;
        this.i++;
      }
    }
    flush();
    return parts;
  }

  private quoted(inPlural: boolean): string {
    const next = this.text.charAt(this.i + 1);
    if (next === "'") {
      this.i += 2;
      return "'";
    }
    if (next === '{' || next === '}' || (next === '#' && inPlural)) {
      // A quoted literal runs to the next lone apostrophe; '' inside it is an apostrophe.
      let value = '';
      this.i++;
      while (this.i < this.text.length) {
        const ch = this.text.charAt(this.i);
        if (ch === "'" && this.text.charAt(this.i + 1) === "'") {
          value += "'";
          this.i += 2;
        } else if (ch === "'") {
          this.i++;
          break;
        } else {
          value += ch;
          this.i++;
        }
      }
      return value;
    }
    this.i++;
    return "'";
  }

  /** `inPlural`: whether `#` refers to an enclosing plural, which nested selects keep. */
  private argument(inPlural: boolean): Part {
    this.i++; // {
    const name = this.until(',}');
    if (!name) this.fail('missing argument name');
    if (this.eat('}')) return { type: 'argument', name };
    this.expect(',');
    const type = this.until(',}');
    if (type === 'number' || type === 'date' || type === 'time') {
      const style = this.eat(',') ? this.until('}') : undefined;
      this.expect('}');
      return { type: 'argument', name, format: type, ...(style ? { style } : {}) };
    }
    if (type !== 'plural' && type !== 'selectordinal' && type !== 'select') {
      this.fail(`unknown argument type "${type}"`);
    }
    this.expect(',');
    return this.choice(type, name, inPlural);
  }

  private choice(type: Choice['type'], name: string, inPlural: boolean): Choice {
    let offset = 0;
    const options: Record<string, readonly Part[]> = {};
    this.skipSpace();
    if (type === 'plural' && this.text.startsWith('offset:', this.i)) {
      this.i += 'offset:'.length;
      const value = this.until(' \t\n{');
      offset = Number(value);
      if (!Number.isFinite(offset)) this.fail(`invalid offset "${value}"`);
    }
    for (;;) {
      this.skipSpace();
      if (this.eat('}')) break;
      if (this.i >= this.text.length) this.fail('expected "}"');
      const selector = this.until(' \t\n{}');
      if (!selector) this.fail('missing selector');
      this.skipSpace();
      this.expect('{');
      options[selector] = this.message(type !== 'select' || inPlural);
      this.expect('}');
    }
    if (!('other' in options)) this.fail(`"${name}" ${type} has no "other" option`);
    return { type, name, offset, options };
  }

  private until(stops: string): string {
    const start = this.i;
    while (this.i < this.text.length && !stops.includes(this.text.charAt(this.i))) this.i++;
    return this.text.slice(start, this.i).trim();
  }

  private skipSpace(): void {
    while (/\s/.test(this.text.charAt(this.i))) this.i++;
  }

  private eat(ch: string): boolean {
    this.skipSpace();
    if (this.text.charAt(this.i) !== ch) return false;
    this.i++;
    return true;
  }

  private expect(ch: string): void {
    if (!this.eat(ch)) this.fail(`expected "${ch}"`);
  }

  private fail(problem: string): never {
    throw new MessageFormatError(
      `Invalid message "${this.text}": ${problem} at offset ${String(this.i)}.`,
    );
  }
}

function render(
  parts: readonly Part[],
  values: Readonly<Record<string, unknown>>,
  locale: string,
  pound: number | null,
): string {
  let out = '';
  for (const part of parts) {
    if (typeof part === 'string') out += part;
    else if (part.type === 'pound')
      out += pound === null ? '#' : numberFormat(locale).format(pound);
    else if (part.type === 'argument') out += formatArgument(part, values[part.name], locale);
    else
      out += render(
        selectOption(part, values[part.name], locale),
        values,
        locale,
        part.type === 'select' ? pound : Number(values[part.name]) - part.offset,
      );
  }
  return out;
}

function selectOption(choice: Choice, value: unknown, locale: string): readonly Part[] {
  const { options } = choice;
  const fallback = options['other'] ?? [];
  if (choice.type === 'select') return options[String(value)] ?? fallback;
  const n = Number(value);
  const exact = options[`=${String(n)}`];
  if (exact) return exact;
  const rules = pluralRules(locale, choice.type === 'selectordinal' ? 'ordinal' : 'cardinal');
  return options[rules.select(n - choice.offset)] ?? fallback;
}

function formatArgument(arg: Argument, value: unknown, locale: string): string {
  if (value === undefined || value === null) return '';
  switch (arg.format) {
    case 'number':
      return numberFormat(locale, arg.style).format(Number(value));
    case 'date':
      return dateFormat(locale, 'date', arg.style).format(toDate(value));
    case 'time':
      return dateFormat(locale, 'time', arg.style).format(toDate(value));
    case undefined:
      if (typeof value === 'number') return numberFormat(locale).format(value);
      if (value instanceof Date) return dateFormat(locale, 'date', undefined).format(value);
      if (typeof value === 'string') return value;
      if (typeof value === 'boolean' || typeof value === 'bigint') return value.toString();
      if (typeof value === 'symbol' || typeof value === 'function') return '';
      return JSON.stringify(value);
  }
}

function toDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(value as string | number);
}

const formatters = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat | Intl.PluralRules>();

function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat | Intl.PluralRules>(
  key: string,
  create: () => T,
): T {
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = create();
    formatters.set(key, formatter);
  }
  return formatter as T;
}

function numberFormat(locale: string, style?: string): Intl.NumberFormat {
  const options: Intl.NumberFormatOptions =
    style === 'percent'
      ? { style: 'percent' }
      : style === 'integer'
        ? { maximumFractionDigits: 0 }
        : {};
  return cached(`n|${locale}|${style ?? ''}`, () => new Intl.NumberFormat(locale, options));
}

function dateFormat(
  locale: string,
  kind: 'date' | 'time',
  style: string | undefined,
): Intl.DateTimeFormat {
  const s = (['short', 'medium', 'long', 'full'] as const).find((x) => x === style) ?? 'medium';
  return cached(
    `${kind}|${locale}|${s}`,
    () => new Intl.DateTimeFormat(locale, kind === 'date' ? { dateStyle: s } : { timeStyle: s }),
  );
}

function pluralRules(locale: string, type: Intl.PluralRuleType): Intl.PluralRules {
  return cached(`p|${locale}|${type}`, () => new Intl.PluralRules(locale, { type }));
}
