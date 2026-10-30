import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { NgComponentOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  Type,
  untracked,
} from '@angular/core';
import { MnemonicLabelText } from '@meridian/actions';
import { I18nService, LogService } from '@meridian/core';
import { Button, Icon } from '@meridian/ui';
import { DIALOG_STYLES } from './dialog-styles';
import { focusFirstField } from './focus';
import { errorText, messageLine } from './message-line';
import { DialogMnemonics, MnemonicButton } from './mnemonics';
import {
  acceptsDialog,
  DialogDescriptor,
  DialogOption,
  DialogResult,
  InputLineDescriptor,
  MessageType,
  NotifyDescriptor,
} from './notify-descriptor';

/** What the displayer opens a {@link DialogFrame} with. */
export interface DialogFrameData {
  readonly descriptor: NotifyDescriptor;
  readonly titleId: string;
  readonly bodyId: string;
}

const ICONS: Readonly<Record<MessageType, string | null>> = {
  plain: null,
  info: 'info',
  warning: 'warning',
  error: 'error',
  question: 'question',
};

/**
 * The frame of every `DialogDisplayer.notify()` dialog: the title, the message (or the input
 * line, or the custom component), the notification line and the buttons. Enter presses the
 * default button, Escape closes with `'closed'`, and Alt with a button's underlined letter
 * presses it (`'&Retry'` in an option's label).
 */
@Component({
  selector: 'mp-dialog-frame',
  imports: [NgComponentOutlet, Button, Icon, MnemonicButton, MnemonicLabelText],
  hostDirectives: [DialogMnemonics],
  template: `
    <div class="mp-dialog-header">
      @if (icon; as name) {
        <mp-icon class="type-icon" [class]="d.messageType" [name]="name" />
      }
      <h2 [id]="data.titleId">{{ title() }}</h2>
    </div>
    <div class="mp-dialog-body" [id]="data.bodyId">
      @if (input; as line) {
        <label class="input-label" [for]="inputId">{{ message() }}</label>
        <input
          type="text"
          class="input"
          [id]="inputId"
          [value]="line.inputText()"
          [attr.aria-invalid]="line.validationError() !== null"
          [attr.aria-describedby]="lineId"
          (input)="setText($event)"
        />
      } @else if (dialog) {
        @if (content(); as type) {
          <ng-container
            *ngComponentOutlet="type; inputs: dialog.inputs; injector: contentInjector"
          />
        }
      } @else {
        <p class="message">{{ message() }}</p>
      }
    </div>
    <div class="mp-dialog-line" [id]="lineId" [class]="line()?.kind ?? ''" aria-live="polite">
      @if (line(); as l) {
        <mp-icon [name]="l.kind" [size]="14" />
        <span>{{ l.text }}</span>
      }
    </div>
    <div class="mp-dialog-buttons">
      @for (option of d.options; track option.id) {
        <button
          mpButton
          type="button"
          [variant]="option === d.defaultOption ? 'primary' : 'default'"
          [disabled]="busy() || (accepts(option) && !d.canAccept())"
          [mpMnemonic]="label(option)"
          (click)="choose(option)"
        >
          <mp-mnemonic-label [label]="label(option)" />
        </button>
      }
    </div>
  `,
  styles: [
    DIALOG_STYLES,
    `
      :host {
        max-inline-size: 90vw;
      }
      .message {
        margin: 0;
        white-space: pre-line;
      }
      .input-label {
        display: block;
        margin-block-end: var(--mp-space-2);
      }
      .input {
        box-sizing: border-box;
        inline-size: 100%;
        min-block-size: var(--mp-control-height);
        padding-inline: var(--mp-space-2);
        font: inherit;
        color: inherit;
        background: var(--mp-color-background);
        border: 1px solid var(--mp-color-control-border);
        border-radius: var(--mp-radius);
      }
      .input[aria-invalid='true'] {
        border-color: var(--mp-color-danger);
      }
    `,
  ],
  host: {
    '(keydown.enter)': 'onEnter($event)',
    '(keydown.escape)': 'onEscape($event)',
  },
})
export class DialogFrame {
  protected readonly data = inject<DialogFrameData>(DIALOG_DATA);
  private readonly ref = inject<DialogRef<DialogResult>>(DialogRef);
  private readonly i18n = inject(I18nService);
  private readonly logger = inject(LogService).forSource('meridian.dialogs');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly d = this.data.descriptor;
  protected readonly icon = ICONS[this.d.messageType];
  protected readonly input = this.d instanceof InputLineDescriptor ? this.d : null;
  protected readonly dialog = this.d instanceof DialogDescriptor ? this.d : null;
  protected readonly inputId = `${this.data.bodyId}-input`;
  protected readonly lineId = `${this.data.bodyId}-line`;
  protected readonly busy = signal(false);
  protected readonly content = signal<Type<unknown> | null>(null);
  protected readonly contentInjector = Injector.create({
    providers: [
      { provide: NotifyDescriptor, useValue: this.d },
      { provide: DialogDescriptor, useValue: this.d },
    ],
    parent: this.dialog?.injector ?? this.injector,
  });

  protected readonly title = computed(() => this.i18n.format(this.d.title()));
  protected readonly message = computed(() => this.i18n.format(this.d.message()));
  protected readonly line = computed(() =>
    messageLine(this.i18n, {
      error: this.d.error() ?? this.input?.validationError() ?? null,
      warning: this.d.warning(),
      info: this.d.info(),
    }),
  );

  constructor() {
    if (this.dialog) void this.loadContent(this.dialog);
  }

  protected label(option: DialogOption): string {
    return this.i18n.format(option.label);
  }

  protected accepts(option: DialogOption): boolean {
    return acceptsDialog(option);
  }

  protected setText(event: Event): void {
    this.input?.inputText.set((event.target as HTMLInputElement).value);
  }

  /** Presses `option`: accepting options validate and run `accept` first. */
  async choose(option: DialogOption): Promise<void> {
    if (untracked(this.busy)) return;
    if (acceptsDialog(option)) {
      if (!untracked(this.d.canAccept)) return;
      this.busy.set(true);
      this.d.error.set(null);
      try {
        await this.d.accept(option.id);
      } catch (error) {
        this.d.error.set(errorText(error));
        return;
      } finally {
        this.busy.set(false);
      }
    }
    this.ref.close(option.id);
  }

  protected onEnter(event: Event): void {
    const target = event.target as HTMLElement;
    if (target.closest('button, textarea, select, a')) return;
    const option = this.d.defaultOption;
    if (!option) return;
    event.preventDefault();
    void this.choose(option);
  }

  protected onEscape(event: Event): void {
    event.preventDefault();
    if (!untracked(this.busy)) this.ref.close('closed');
  }

  private async loadContent(dialog: DialogDescriptor): Promise<void> {
    try {
      this.content.set(await dialog.component());
      afterNextRender(
        () => {
          const body = this.host.nativeElement.querySelector('.mp-dialog-body');
          if (!(body instanceof HTMLElement)) return;
          focusFirstField(body);
        },
        { injector: this.injector },
      );
    } catch (error) {
      this.logger.error('Could not load the dialog content.', error);
      this.d.error.set(errorText(error));
      this.d.valid.set(false);
    }
  }
}
