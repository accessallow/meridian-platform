import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { NgComponentOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { MnemonicLabelText } from '@meridian/actions';
import { I18nService, MessageRef, msg } from '@meridian/core';
import { Button, Icon } from '@meridian/ui';
import { errorText, messageLine } from './message-line';
import { DialogMnemonics, MnemonicButton } from './mnemonics';
import { DIALOG_STYLES } from './dialog-styles';
import { focusFirstField } from './focus';
import { WizardDescriptor, WizardPanel, WizardPanelContext } from './wizard';

/** What the displayer opens a {@link WizardFrame} with. */
export interface WizardFrameData {
  readonly wizard: WizardDescriptor;
  readonly titleId: string;
}

/** How a wizard dialog closed. */
export interface WizardOutcome {
  readonly finished: boolean;
  readonly value?: unknown;
}

/**
 * The frame of a running wizard: the steps side bar, the current panel, the notification line
 * (or the finish progress), and Back, Next, Finish and Cancel. Enter presses Next or Finish;
 * Escape cancels, aborting a running finish.
 */
@Component({
  selector: 'mp-wizard-frame',
  imports: [NgComponentOutlet, Button, Icon, MnemonicButton, MnemonicLabelText],
  hostDirectives: [DialogMnemonics],
  template: `
    <div class="mp-dialog-header">
      <h2 [id]="data.titleId">{{ title() }}</h2>
    </div>
    <div class="wizard">
      <nav class="steps" [attr.aria-label]="text('meridian.dialogs.steps')">
        <h3>{{ text('meridian.dialogs.steps') }}</h3>
        <ol>
          @for (panel of panels(); track panel.id; let i = $index) {
            <li [class.current]="i === index()" [attr.aria-current]="i === index() ? 'step' : null">
              {{ format(panel.title) }}
            </li>
          }
        </ol>
      </nav>
      <section class="mp-dialog-body panel" tabindex="-1" [attr.aria-labelledby]="panelTitleId">
        @if (current(); as panel) {
          <h3 class="panel-title" [id]="panelTitleId">{{ format(panel.title) }}</h3>
          @if (component.value(); as type) {
            <ng-container
              *ngComponentOutlet="type; inputs: panel.inputs ?? {}; injector: panelInjector()"
            />
          }
        }
      </section>
    </div>
    @if (finishing()) {
      <div class="mp-dialog-line progress" aria-live="polite">
        <progress
          [attr.value]="progress().fraction"
          max="1"
          [attr.aria-label]="progress().message"
        ></progress>
        <span>{{ progress().message }}</span>
      </div>
    } @else {
      <div class="mp-dialog-line" [class]="line()?.kind ?? ''" aria-live="polite">
        @if (line(); as l) {
          <mp-icon [name]="l.kind" [size]="14" />
          <span>{{ l.text }}</span>
        }
      </div>
    }
    <div class="mp-dialog-buttons">
      <button
        mpButton
        type="button"
        [disabled]="busy() || index() === 0"
        [mpMnemonic]="text('meridian.dialogs.back')"
        (click)="back()"
      >
        <mp-mnemonic-label [label]="text('meridian.dialogs.back')" />
      </button>
      <button
        mpButton
        type="button"
        [variant]="isLast() ? 'default' : 'primary'"
        [disabled]="busy() || !canNext()"
        [mpMnemonic]="text('meridian.dialogs.next')"
        (click)="next()"
      >
        <mp-mnemonic-label [label]="text('meridian.dialogs.next')" />
      </button>
      <button
        mpButton
        type="button"
        [variant]="isLast() ? 'primary' : 'default'"
        [disabled]="busy() || !canFinish()"
        [mpMnemonic]="text('meridian.dialogs.finish')"
        (click)="finish()"
      >
        <mp-mnemonic-label [label]="text('meridian.dialogs.finish')" />
      </button>
      <button mpButton type="button" (click)="cancel()">
        {{ text('meridian.dialogs.cancel') }}
      </button>
    </div>
  `,
  styles: [
    DIALOG_STYLES,
    `
      .wizard {
        display: flex;
        flex: 1;
        min-block-size: 0;
      }
      .steps {
        flex: 0 0 180px;
        padding: var(--mp-space-4);
        background: var(--mp-color-background);
        border-inline-end: 1px solid var(--mp-color-border);
      }
      h3 {
        margin: 0 0 var(--mp-space-3);
        font-size: inherit;
        font-weight: 600;
      }
      ol {
        margin: 0;
        padding-inline-start: 1.5em;
      }
      li {
        padding-block: var(--mp-space-1);
        color: var(--mp-color-text-muted);
      }
      li.current {
        font-weight: 600;
        color: var(--mp-color-text);
      }
      .panel:focus {
        outline: none;
      }
      .panel {
        min-block-size: 220px;
      }
      .progress progress {
        flex: 0 0 160px;
      }
    `,
  ],
  host: {
    '(keydown.enter)': 'onEnter($event)',
    '(keydown.escape)': 'onEscape($event)',
  },
})
export class WizardFrame {
  protected readonly data = inject<WizardFrameData>(DIALOG_DATA);
  private readonly ref = inject<DialogRef<WizardOutcome>>(DialogRef);
  private readonly i18n = inject(I18nService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly wizard = this.data.wizard;
  private readonly contexts = new Map<string, WizardPanelContext>();
  private readonly injectors = new Map<string, Injector>();
  private readonly position = signal(0);
  private abort: AbortController | null = null;

  protected readonly panelTitleId = `${this.data.titleId}-panel`;
  protected readonly busy = signal(false);
  protected readonly finishing = signal(false);
  protected readonly finishError = signal<string | null>(null);
  protected readonly progress = signal<{ message: string; fraction: number | null }>({
    message: '',
    fraction: null,
  });

  protected readonly title = computed(() => this.i18n.format(this.wizard.title()));
  protected readonly panels = this.wizard.panels;
  /** The current panel's index, kept in range when the panel list shrinks. */
  readonly index = computed(() => Math.max(0, Math.min(this.position(), this.panels().length - 1)));
  /** The current panel. */
  readonly current = computed((): WizardPanel | null => this.panels()[this.index()] ?? null);
  protected readonly isLast = computed(() => this.index() === this.panels().length - 1);

  /** Keyed by id: rebuilt panel objects (the list is recomputed as data changes) keep their component. */
  private readonly currentId = computed(() => this.current()?.id);

  protected readonly component = resource({
    params: () => this.currentId(),
    loader: async () => untracked(this.current)?.component() ?? null,
  });

  protected readonly panelInjector = computed(() => {
    const panel = this.current();
    return panel ? this.injectorFor(panel) : this.injector;
  });

  private readonly currentError = computed(() => {
    const panel = this.current();
    return panel ? (panel.validate?.() ?? null) : null;
  });

  protected readonly line = computed(() => {
    const panel = this.current();
    const context = panel ? this.contextFor(panel) : null;
    return messageLine(this.i18n, {
      error: this.finishError() ?? this.currentError(),
      warning: context?.warning() ?? null,
      info: context?.info() ?? null,
    });
  });

  /** Whether Next is enabled. */
  readonly canNext = computed(() => {
    const panel = this.current();
    return panel !== null && !this.isLast() && this.isValid(panel);
  });

  /** Whether Finish is enabled: every panel is valid, and this is the last or a finishable one. */
  readonly canFinish = computed(() => {
    const panel = this.current();
    if (!panel || !(this.isLast() || panel.finishable)) return false;
    return this.panels().every((p) => this.isValid(p));
  });

  constructor() {
    // Moves the focus into each panel once its component has rendered.
    let focused: string | null = null;
    afterRenderEffect({
      read: () => {
        const id = this.currentId();
        if (id === undefined || id === focused || !this.component.value()) return;
        focused = id;
        const body = this.host.nativeElement.querySelector('.panel');
        if (!(body instanceof HTMLElement)) return;
        // A panel may have no field, or none yet: the keyboard must not fall out of the dialog.
        if (!focusFirstField(body)) body.focus();
      },
    });
  }

  /** Goes to the previous panel. */
  back(): void {
    if (untracked(this.busy) || untracked(this.index) === 0) return;
    this.finishError.set(null);
    this.position.set(untracked(this.index) - 1);
  }

  /** Goes to the next panel if the current one is valid. */
  next(): void {
    if (untracked(this.busy) || !untracked(this.canNext)) return;
    this.finishError.set(null);
    this.position.set(untracked(this.index) + 1);
  }

  /** Runs the wizard's finish; closes the dialog with its value, or shows its error. */
  async finish(): Promise<void> {
    if (untracked(this.busy) || !untracked(this.canFinish)) return;
    const abort = new AbortController();
    this.abort = abort;
    this.busy.set(true);
    this.finishing.set(true);
    this.finishError.set(null);
    this.progress.set({ message: this.text('meridian.dialogs.finishing'), fraction: null });
    try {
      const value = await this.wizard.finish({
        signal: abort.signal,
        report: (message: MessageRef, fraction?: number) => {
          this.progress.set({ message: this.i18n.format(message), fraction: fraction ?? null });
        },
      });
      if (!abort.signal.aborted) this.ref.close({ finished: true, value });
    } catch (error) {
      if (!abort.signal.aborted) this.finishError.set(errorText(error));
    } finally {
      this.abort = null;
      this.busy.set(false);
      this.finishing.set(false);
    }
  }

  /** Closes the wizard, aborting a running finish. */
  cancel(): void {
    this.abort?.abort();
    this.ref.close({ finished: false });
  }

  protected text(key: string): string {
    return this.i18n.format(msg(key));
  }

  protected format(ref: MessageRef): string {
    return this.i18n.format(ref);
  }

  protected onEnter(event: Event): void {
    const target = event.target as HTMLElement;
    if (target.closest('button, textarea, select, a')) return;
    event.preventDefault();
    if (untracked(this.canFinish) && untracked(this.isLast)) void this.finish();
    else this.next();
  }

  protected onEscape(event: Event): void {
    event.preventDefault();
    this.cancel();
  }

  private isValid(panel: WizardPanel): boolean {
    return (panel.validate?.() ?? null) === null && this.contextFor(panel).valid();
  }

  private contextFor(panel: WizardPanel): WizardPanelContext {
    let context = this.contexts.get(panel.id);
    if (!context) {
      context = new WizardPanelContext(panel, this.wizard);
      this.contexts.set(panel.id, context);
    }
    return context;
  }

  private injectorFor(panel: WizardPanel): Injector {
    let injector = this.injectors.get(panel.id);
    if (!injector) {
      injector = Injector.create({
        providers: [
          { provide: WizardPanelContext, useValue: this.contextFor(panel) },
          { provide: WizardDescriptor, useValue: this.wizard },
        ],
        parent: this.wizard.injector ?? this.injector,
      });
      this.injectors.set(panel.id, injector);
    }
    return injector;
  }
}
