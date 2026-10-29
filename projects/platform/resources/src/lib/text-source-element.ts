import { Component, computed, inject, signal, untracked } from '@angular/core';
import { I18nService, msg } from '@meridian/core';
import { mimeChain } from './mime';
import { MultiViewElementContext } from './multiview';
import { TextEdit } from './text-edit';

/**
 * The built-in Source element for text files (`text/plain`, and so every text, JSON and XML
 * type): a plain text editor with undo and redo of typing, Wrap Lines, and Format for JSON.
 */
@Component({
  selector: 'mp-text-source-element',
  template: `
    <textarea
      class="source"
      spellcheck="false"
      [class.wrap]="wrap()"
      [attr.aria-label]="label()"
      [value]="text()"
      (input)="onInput($event)"
    ></textarea>
  `,
  styles: `
    :host {
      display: block;
      block-size: 100%;
    }
    .source {
      box-sizing: border-box;
      display: block;
      inline-size: 100%;
      block-size: 100%;
      margin: 0;
      padding: var(--mp-space-3);
      font-family: var(--mp-font-family-mono);
      font-size: var(--mp-font-size);
      line-height: 1.5;
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
      border: 0;
      resize: none;
      white-space: pre;
      overflow: auto;
    }
    .source.wrap {
      white-space: pre-wrap;
    }
  `,
})
export class TextSourceElement {
  private readonly context = inject(MultiViewElementContext);
  private readonly i18n = inject(I18nService);
  private readonly data = this.context.dataObject;
  /** Whether long lines wrap. */
  readonly wrap = signal(false);
  protected readonly text = computed(() => this.data.text() ?? '');
  protected readonly label = computed(() =>
    this.i18n.format(msg('meridian.resources.sourceOf', { name: this.data.displayName() })),
  );

  constructor() {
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
