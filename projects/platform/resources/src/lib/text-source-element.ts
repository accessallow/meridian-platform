import {
  afterRenderEffect,
  Component,
  computed,
  Directive,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { ContributionRegistry, I18nService, LogService, msg } from '@meridian/core';
import { mimeChain } from './mime';
import { MultiViewElementContext } from './multiview';
import { IndentKeys } from './indent-keys';
import { highlightingFolder, textPieces, Tokenizer } from './syntax';
import { TextEdit } from './text-edit';

let nextSource = 0;

/** Texts longer than this are not coloured, so typing stays fast. */
export const HIGHLIGHT_LIMIT = 200_000;

/** Keeps its element scrolled to the given position. */
@Directive({ selector: '[mpScrollSync]' })
class ScrollSync {
  readonly mpScrollSync = input.required<{ readonly top: number; readonly left: number }>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterRenderEffect({
      write: () => {
        const { top, left } = this.mpScrollSync();
        this.element.scrollTop = top;
        this.element.scrollLeft = left;
      },
    });
  }
}

/**
 * The built-in Source element for text files (`text/plain`, and so every text, JSON and XML
 * type): a text editor with undo and redo of typing, Wrap Lines, and Format for JSON. Tab and
 * Shift+Tab indent and outdent; Escape, then Tab, leaves the editor.
 *
 * Text is coloured by the tokenizer registered for the first MIME type along the file's chain
 * that has one (`registerHighlighters`). The text area stays the editor, so typing, selection,
 * undo and assistive technology work as usual; a coloured copy of the text lies under it and
 * scrolls with it.
 */
@Component({
  selector: 'mp-text-source-element',
  imports: [ScrollSync, IndentKeys],
  template: `
    <div class="editor" [class.wrap]="wrap()" [class.highlighted]="highlighted()">
      @if (highlighted()) {
        <!-- Kept on one line: whitespace inside pre would show. -->
        <!-- prettier-ignore -->
        <pre class="layer highlight" aria-hidden="true" [mpScrollSync]="scroll()">@for (piece of pieces(); track $index) {<span [class]="piece.kind ? 'tk-' + piece.kind : ''" [textContent]="piece.text"></span>}<span [textContent]="tail"></span></pre>
      }
      <textarea
        mpIndentKeys
        class="layer source"
        spellcheck="false"
        [class.wrap]="wrap()"
        [attr.aria-label]="label()"
        [attr.aria-describedby]="keysId"
        [value]="text()"
        (input)="onInput($event)"
        (scroll)="onScroll($event)"
      ></textarea>
      <span class="cdk-visually-hidden" [id]="keysId">{{ keysHint() }}</span>
    </div>
  `,
  styles: `
    :host {
      display: block;
      block-size: 100%;
    }
    .editor {
      position: relative;
      block-size: 100%;
      background: var(--mp-color-surface);
    }
    /* The text area and the coloured copy must lay text out identically. */
    .layer {
      box-sizing: border-box;
      display: block;
      inline-size: 100%;
      block-size: 100%;
      margin: 0;
      padding: var(--mp-space-3);
      font-family: var(--mp-font-family-mono);
      font-size: var(--mp-font-size);
      font-variant-ligatures: none;
      line-height: 1.5;
      tab-size: 4;
      white-space: pre;
      overflow: auto;
      scrollbar-gutter: stable;
    }
    .wrap .layer {
      white-space: pre-wrap;
    }
    .source {
      position: relative;
      color: var(--mp-color-text);
      background: transparent;
      border: 0;
      resize: none;
    }
    .highlighted .source {
      color: transparent;
      caret-color: var(--mp-color-text);
    }
    .highlight {
      position: absolute;
      inset: 0;
      overflow: hidden;
      color: var(--mp-color-text);
      pointer-events: none;
    }
    .tk-keyword,
    .tk-heading {
      color: var(--mp-color-syntax-keyword);
    }
    .tk-heading {
      font-weight: 700;
    }
    .tk-string {
      color: var(--mp-color-syntax-string);
    }
    .tk-number {
      color: var(--mp-color-syntax-number);
    }
    .tk-comment {
      color: var(--mp-color-syntax-comment);
      font-style: italic;
    }
    .tk-name {
      color: var(--mp-color-syntax-name);
    }
    .tk-punctuation {
      color: var(--mp-color-text-muted);
    }
    .tk-emphasis {
      font-style: italic;
    }
  `,
})
export class TextSourceElement {
  private readonly context = inject(MultiViewElementContext);
  private readonly i18n = inject(I18nService);
  private readonly registry = inject(ContributionRegistry);
  private readonly logger = inject(LogService).forSource('meridian.resources');
  private readonly data = this.context.dataObject;
  /** Whether long lines wrap. */
  readonly wrap = signal(false);
  /** The tokenizer for the file's type, once loaded; `null` for plain text. */
  readonly tokenizer = signal<Tokenizer | null>(null);
  protected readonly text = computed(() => this.data.text() ?? '');
  protected readonly label = computed(() =>
    this.i18n.format(msg('meridian.resources.sourceOf', { name: this.data.displayName() })),
  );
  protected readonly keysId = `mp-source-keys-${String(++nextSource)}`;
  protected readonly keysHint = computed(() =>
    this.i18n.format(msg('meridian.resources.sourceKeys')),
  );
  /** Where the text area is scrolled to, for the coloured copy. */
  protected readonly scroll = signal({ top: 0, left: 0 });
  /** An extra line, so that the copy can scroll as far as the text area with its scroll bar. */
  protected readonly tail = '\n ';

  /** Whether the text is coloured: a tokenizer is loaded and the text is not too long. */
  readonly highlighted = computed(
    () => this.tokenizer() !== null && this.text().length <= HIGHLIGHT_LIMIT,
  );

  protected readonly pieces = computed(() => {
    const tokenizer = this.tokenizer();
    const text = this.text();
    if (!tokenizer || !this.highlighted()) return [];
    try {
      return textPieces(text, tokenizer(text));
    } catch (error) {
      this.logger.error('The syntax highlighter failed.', error);
      return [{ text, kind: null }];
    }
  });

  constructor() {
    void this.loadTokenizer();
    const json = mimeChain(untracked(this.data.resource.mimeType)).includes('application/json');
    this.context.toolbar.set([
      {
        id: 'wrap',
        label: msg('meridian.resources.wrap'),
        icon: 'wrap',
        pressed: () => this.wrap(),
        run: () => {
          this.wrap.update((w) => !w);
        },
      },
      ...(json
        ? [
            {
              id: 'format',
              label: msg('meridian.resources.formatJson'),
              icon: 'properties',
              enabled: () => this.isValidJson(),
              run: () => {
                this.formatJson();
              },
            },
          ]
        : []),
    ]);
  }

  protected onScroll(event: Event): void {
    const area = event.target as HTMLTextAreaElement;
    this.scroll.set({ top: area.scrollTop, left: area.scrollLeft });
  }

  /** Applies typed text. */
  protected onInput(event: Event): void {
    this.change((event.target as HTMLTextAreaElement).value, 'Typing', true);
  }

  /** Pretty-prints the JSON text as one undoable edit. */
  formatJson(): void {
    const text = untracked(this.text);
    try {
      this.change(`${JSON.stringify(JSON.parse(text), null, 2)}\n`, 'Format', false);
    } catch {
      // Invalid JSON stays as it is; the button is disabled for it.
    }
  }

  private async loadTokenizer(): Promise<void> {
    for (const mimeType of mimeChain(untracked(this.data.resource.mimeType))) {
      const entry = this.registry.folder(highlightingFolder(mimeType)).entries()[0];
      if (!entry?.hasInstance) continue;
      try {
        const tokenizer = await entry.instance();
        if (typeof tokenizer === 'function') this.tokenizer.set(tokenizer as Tokenizer);
      } catch (error) {
        this.logger.error(`Cannot load the syntax highlighter for ${mimeType}.`, error);
      }
      return;
    }
  }

  private isValidJson(): boolean {
    try {
      JSON.parse(this.text());
      return true;
    } catch {
      return false;
    }
  }

  private change(after: string, label: string, mergeable: boolean): void {
    const before = untracked(this.text);
    if (before === after) return;
    this.data.setText(after);
    this.context.undoRedo.addEdit(new TextEdit(this.data, label, before, after, mergeable));
  }
}
