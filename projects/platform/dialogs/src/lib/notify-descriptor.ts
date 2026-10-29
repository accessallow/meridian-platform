import { computed, Injector, signal, Signal, Type, WritableSignal } from '@angular/core';
import { MessageRef, msg } from '@meridian/core';

/** The kind of message, which picks the icon, the default title and the ARIA role. */
export type MessageType = 'plain' | 'info' | 'warning' | 'error' | 'question';

/** A standard set of buttons. */
export type OptionType = 'ok' | 'okCancel' | 'yesNo' | 'yesNoCancel';

/**
 * How a dialog closed: the id of the button that closed it (`'ok'`, `'yes'`, `'no'`,
 * `'cancel'` or a custom option's id), or `'closed'` when the user pressed Escape.
 */
export type DialogResult = 'ok' | 'cancel' | 'yes' | 'no' | 'closed' | (string & {});

/** One button of a dialog. */
export interface DialogOption {
  readonly id: string;
  readonly label: MessageRef;
  /** The default button, pressed by Enter. */
  readonly primary?: boolean;
  /**
   * Whether the button accepts the dialog: it is enabled only while the descriptor is valid, and
   * runs the descriptor's `accept` before closing. Default: `true` for `ok` and `yes`.
   */
  readonly accepts?: boolean;
}

/** Options shared by every {@link NotifyDescriptor}. */
export interface NotifyOptions {
  readonly title?: MessageRef;
  readonly messageType?: MessageType;
  /** A standard button set. Ignored when `options` is given. */
  readonly optionType?: OptionType;
  /** Custom buttons, in order. */
  readonly options?: readonly DialogOption[];
}

const OK: DialogOption = { id: 'ok', label: msg('meridian.dialogs.ok'), primary: true };
const CANCEL: DialogOption = { id: 'cancel', label: msg('meridian.dialogs.cancel') };
const YES: DialogOption = { id: 'yes', label: msg('meridian.dialogs.yes'), primary: true };
const NO: DialogOption = { id: 'no', label: msg('meridian.dialogs.no') };

const OPTION_SETS: Readonly<Record<OptionType, readonly DialogOption[]>> = {
  ok: [OK],
  okCancel: [OK, CANCEL],
  yesNo: [YES, NO],
  yesNoCancel: [YES, NO, CANCEL],
};

const TITLES: Readonly<Record<MessageType, MessageRef>> = {
  plain: '',
  info: msg('meridian.dialogs.information'),
  warning: msg('meridian.dialogs.warning'),
  error: msg('meridian.dialogs.error'),
  question: msg('meridian.dialogs.question'),
};

/** Whether choosing `option` accepts the dialog (see {@link DialogOption.accepts}). */
export function acceptsDialog(option: DialogOption): boolean {
  return option.accepts ?? (option.id === 'ok' || option.id === 'yes');
}

/**
 * What a dialog shows and how it may close: the `NotifyDescriptor` equivalent. Pass one to
 * `DialogDisplayer.notify()`, which resolves with the {@link DialogResult}.
 *
 * Use the subclasses: `NotifyDescriptor.Message`, `.Confirmation`, `.InputLine`, and
 * `DialogDescriptor` for a dialog with your own component.
 *
 * The notification line (`error`, `warning`, `info`) and `valid` are signals that the dialog's
 * content may set at any time. While `valid` is `false`, accepting buttons are disabled.
 */
export class NotifyDescriptor {
  /** An information, warning or error message with an OK button. */
  declare static readonly Message: typeof MessageDescriptor;
  /** A question with Yes, No and Cancel (or another {@link OptionType}). */
  declare static readonly Confirmation: typeof ConfirmationDescriptor;
  /** A one-line text input with OK and Cancel. */
  declare static readonly InputLine: typeof InputLineDescriptor;

  readonly title: WritableSignal<MessageRef>;
  readonly message: WritableSignal<MessageRef>;
  readonly messageType: MessageType;
  readonly options: readonly DialogOption[];
  /** Set to `false` to disable the accepting buttons. */
  readonly valid: WritableSignal<boolean> = signal(true);
  /** Whether accepting buttons are enabled: {@link valid} and the subclass's own checks. */
  readonly canAccept: Signal<boolean> = computed(() => this.valid() && this.isAcceptable());
  /** An error on the notification line. */
  readonly error = signal<MessageRef | null>(null);
  readonly warning = signal<MessageRef | null>(null);
  readonly info = signal<MessageRef | null>(null);

  constructor(message: MessageRef, options: NotifyOptions = {}) {
    this.message = signal(message);
    this.messageType = options.messageType ?? 'plain';
    this.title = signal(options.title ?? TITLES[this.messageType]);
    this.options = options.options ?? OPTION_SETS[options.optionType ?? 'okCancel'];
  }

  /** The option Enter presses: the primary one, else the first. */
  get defaultOption(): DialogOption | null {
    return this.options.find((o) => o.primary) ?? this.options[0] ?? null;
  }

  /**
   * Runs before an accepting button closes the dialog. Throwing keeps the dialog open and shows
   * the error. The base implementation does nothing.
   */
  accept(optionId: string): void | Promise<void> {
    return this.acceptHandler?.(optionId);
  }

  /** What {@link accept} runs, if anything. */
  protected acceptHandler: ((optionId: string) => void | Promise<void>) | undefined;

  /** Subclasses' extra condition for {@link canAccept}. Read signals to stay live. */
  protected isAcceptable(): boolean {
    return true;
  }
}

/** A message with an OK button: `new NotifyDescriptor.Message('Saved.', 'info')`. */
export class MessageDescriptor extends NotifyDescriptor {
  constructor(message: MessageRef, messageType: MessageType = 'info', title?: MessageRef) {
    super(message, { messageType, optionType: 'ok', ...(title !== undefined ? { title } : {}) });
  }
}

/** Options of a {@link ConfirmationDescriptor}. */
export interface ConfirmationOptions extends NotifyOptions {
  /** Default `'yesNoCancel'`. */
  readonly optionType?: OptionType;
}

/**
 * A question: `new NotifyDescriptor.Confirmation('Delete "Acme"?', { optionType: 'yesNo' })`.
 * Resolves with `'yes'`, `'no'`, `'cancel'` (or `'ok'`) or `'closed'`.
 */
export class ConfirmationDescriptor extends NotifyDescriptor {
  constructor(message: MessageRef, options: ConfirmationOptions = {}) {
    super(message, {
      messageType: 'question',
      ...options,
      optionType: options.optionType ?? 'yesNoCancel',
    });
  }
}

/** Options of an {@link InputLineDescriptor}. */
export interface InputLineOptions extends NotifyOptions {
  /** The initial text. */
  readonly value?: string;
  /** Returns an error message for invalid text, or `null`. OK is disabled while it fails. */
  readonly validate?: (text: string) => MessageRef | null;
}

/**
 * A one-line text input: `new NotifyDescriptor.InputLine('Name:', 'Rename')`. After `'ok'`,
 * read the text from {@link inputText}.
 */
export class InputLineDescriptor extends NotifyDescriptor {
  readonly inputText: WritableSignal<string>;
  /** The validation error of the current text. */
  readonly validationError: Signal<MessageRef | null>;

  constructor(label: MessageRef, title: MessageRef, options: InputLineOptions = {}) {
    super(label, { title, optionType: 'okCancel', ...options });
    this.inputText = signal(options.value ?? '');
    const validate = options.validate;
    this.validationError = computed(() => (validate ? validate(this.inputText()) : null));
  }

  protected override isAcceptable(): boolean {
    return this.validationError() === null;
  }
}

/** Options of a {@link DialogDescriptor}. */
export interface DialogOptions extends NotifyOptions {
  /** Loads the content component: `() => import('./form').then((m) => m.Form)`. */
  readonly component: () => Type<unknown> | Promise<Type<unknown>>;
  /** Inputs for the component. */
  readonly inputs?: Readonly<Record<string, unknown>>;
  /** Runs before an accepting button closes the dialog; throwing keeps it open. */
  readonly accept?: (optionId: string) => void | Promise<void>;
  /** The component's parent injector. Default: the displayer's. */
  readonly injector?: Injector;
  /** CSS width, e.g. `'480px'`. */
  readonly width?: string;
}

/**
 * A dialog with your own content: the `DialogDescriptor` equivalent. The component can
 * `inject(DialogDescriptor)` to set `valid` (OK is enabled only while it is `true`) and the
 * notification line.
 *
 * @example
 * const descriptor = new DialogDescriptor({
 *   title: 'Connect',
 *   component: () => import('./connect-form').then((m) => m.ConnectForm),
 *   accept: () => connection.open(), // the dialog stays open, showing the error, if it fails
 * });
 * if ((await displayer.notify(descriptor)) === 'ok') …
 */
export class DialogDescriptor extends NotifyDescriptor {
  readonly component: DialogOptions['component'];
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly injector: Injector | undefined;
  readonly width: string | undefined;

  constructor(options: DialogOptions) {
    super('', options);
    this.component = options.component;
    this.inputs = options.inputs ?? {};
    this.injector = options.injector;
    this.width = options.width;
    this.acceptHandler = options.accept;
  }
}

Object.assign(NotifyDescriptor, {
  Message: MessageDescriptor,
  Confirmation: ConfirmationDescriptor,
  InputLine: InputLineDescriptor,
});
