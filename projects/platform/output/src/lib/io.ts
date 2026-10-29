import { computed, inject, Injectable, Injector, Signal, signal, untracked } from '@angular/core';
import { WindowManager } from '@meridian/windows';
import { AnsiStyle, parseAnsi, PLAIN } from './ansi';

/** The two streams of an {@link InputOutput}. */
export type OutputStream = 'out' | 'err';

/** A hyperlink in the output. */
export interface OutputLink {
  /** Runs when the user activates the link. */
  readonly onClick: () => void;
  /** Marks links worth jumping to, such as compiler errors. Shown emphasised. */
  readonly important?: boolean;
}

/** A link, or just its click handler. */
export type LinkHandler = OutputLink | (() => void);

/** A run of text with one style. */
export interface OutputSegment {
  readonly text: string;
  readonly stream: OutputStream;
  /** An ANSI colour index from 0 to 15, or `null` for the stream's default colour. */
  readonly color: number | null;
  readonly bold: boolean;
  readonly link: OutputLink | null;
}

/** One line of output. */
export interface OutputLine {
  /** Unique and increasing within its {@link InputOutput}. */
  readonly id: number;
  readonly segments: readonly OutputSegment[];
  /** The line's plain text. */
  readonly text: string;
}

/** The most lines an {@link InputOutput} keeps. Older lines are dropped. */
export const MAX_OUTPUT_LINES = 10_000;

/**
 * Writes to one stream of an {@link InputOutput}: the `OutputWriter` equivalent. Text may contain
 * newlines and ANSI colour sequences.
 */
export class OutputWriter {
  constructor(
    private readonly io: InputOutput,
    readonly stream: OutputStream,
  ) {}

  /** Appends `text`, as a hyperlink if `link` is given. */
  print(text: string, link?: LinkHandler): void {
    this.io.append(this.stream, text, link);
  }

  /** Appends `text` and ends the line. */
  println(text = '', link?: LinkHandler): void {
    this.io.append(this.stream, `${text}\n`, link);
  }

  /** Clears the whole output, as NetBeans' `OutputWriter.reset()` does. */
  reset(): void {
    this.io.clear();
  }
}

interface IOHost {
  select(io: InputOutput): void;
  remove(io: InputOutput): void;
}

/**
 * A named output tab with `out` and `err` writers: the `InputOutput` equivalent. Get one from
 * {@link IOProvider.getIO}.
 */
export class InputOutput {
  readonly out: OutputWriter = new OutputWriter(this, 'out');
  readonly err: OutputWriter = new OutputWriter(this, 'err');
  private buffer: OutputLine[] = [];
  private open = false;
  private nextLine = 0;
  private readonly styles: Record<OutputStream, AnsiStyle> = { out: PLAIN, err: PLAIN };
  private readonly version = signal(0);
  private readonly isClosed = signal(false);

  /** The lines written so far, oldest first. */
  readonly lines: Signal<readonly OutputLine[]> = computed(() => {
    this.version();
    return [...this.buffer];
  });

  /** Whether the tab was closed. A closed tab still accepts output, but nobody sees it. */
  readonly closed: Signal<boolean> = this.isClosed.asReadonly();

  constructor(
    readonly name: string,
    private readonly host: IOHost,
  ) {}

  /** Writes `text` to `stream`. Used by the writers. */
  append(stream: OutputStream, text: string, link?: LinkHandler): void {
    const resolved: OutputLink | null =
      link === undefined ? null : typeof link === 'function' ? { onClick: link } : link;
    const { runs, style } = parseAnsi(text, this.styles[stream]);
    this.styles[stream] = style;
    for (const run of runs) {
      const parts = run.text.split('\n');
      parts.forEach((part, i) => {
        if (i > 0) this.endLine();
        if (part === '') return;
        this.addSegment({
          text: part,
          stream,
          color: run.style.color,
          bold: run.style.bold,
          link: resolved,
        });
      });
    }
    if (this.buffer.length > MAX_OUTPUT_LINES) {
      this.buffer.splice(0, this.buffer.length - MAX_OUTPUT_LINES);
    }
    untracked(() => {
      this.version.update((v) => v + 1);
    });
  }

  /** Removes all output. */
  clear(): void {
    this.buffer = [];
    this.open = false;
    untracked(() => {
      this.version.update((v) => v + 1);
    });
  }

  /** Shows this tab in the Output window, opening it if needed. */
  select(): void {
    this.host.select(this);
  }

  /** Closes the tab. */
  close(): void {
    if (untracked(this.isClosed)) return;
    this.isClosed.set(true);
    this.host.remove(this);
  }

  private addSegment(segment: OutputSegment): void {
    const last = this.open ? this.buffer.at(-1) : undefined;
    if (!last) {
      this.buffer.push({ id: this.nextLine++, segments: [segment], text: segment.text });
      this.open = true;
      return;
    }
    this.buffer[this.buffer.length - 1] = {
      id: last.id,
      segments: [...last.segments, segment],
      text: last.text + segment.text,
    };
  }

  private endLine(): void {
    if (!this.open) this.buffer.push({ id: this.nextLine++, segments: [], text: '' });
    this.open = false;
  }
}

/** The id of the Output window view. */
export const OUTPUT_VIEW_ID = 'meridian.output';

/**
 * Hands out output tabs: the `IOProvider` equivalent.
 *
 * @example
 * const io = inject(IOProvider).getIO('Export');
 * io.select();
 * io.out.println('Exporting 200 customers…');
 * io.err.println('\u001b[33mSkipped 2 customers without e-mail\u001b[0m');
 * io.out.println('Open export.csv', () => openFile('export.csv'));
 */
@Injectable({ providedIn: 'root' })
export class IOProvider {
  private readonly injector = inject(Injector);
  private readonly all = signal<readonly InputOutput[]>([]);
  private readonly current = signal<InputOutput | null>(null);
  private readonly host: IOHost = {
    select: (io) => {
      this.show(io);
    },
    remove: (io) => {
      this.remove(io);
    },
  };

  /** The open tabs, in creation order. */
  readonly ios: Signal<readonly InputOutput[]> = this.all.asReadonly();

  /** The tab shown in the Output window: the selected one, else the last. */
  readonly selected: Signal<InputOutput | null> = computed(() => {
    const ios = this.all();
    const current = this.current();
    return current && ios.includes(current) ? current : (ios.at(-1) ?? null);
  });

  /**
   * Returns the open tab named `name`, creating it if needed. With `newIO`, always creates a
   * new tab (with the same name if one exists).
   */
  getIO(name: string, newIO = false): InputOutput {
    const existing = newIO ? undefined : untracked(this.all).find((io) => io.name === name);
    if (existing) return existing;
    const io = new InputOutput(name, this.host);
    untracked(() => {
      this.all.update((ios) => [...ios, io]);
    });
    return io;
  }

  /** Shows `io` in the Output window without opening the window. */
  setSelected(io: InputOutput): void {
    this.current.set(io);
  }

  private show(io: InputOutput): void {
    this.current.set(io);
    const windows = this.injector.get(WindowManager, null);
    void windows?.open(OUTPUT_VIEW_ID);
  }

  private remove(io: InputOutput): void {
    this.all.update((ios) => ios.filter((i) => i !== io));
  }
}
