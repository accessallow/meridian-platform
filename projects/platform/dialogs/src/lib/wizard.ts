import { computed, Injector, Signal, signal, Type, WritableSignal } from '@angular/core';
import { MessageRef } from '@meridian/core';

/** One page of a wizard. */
export interface WizardPanel {
  /** Unique within the wizard. */
  readonly id: string;
  /** Shown in the steps side bar and above the panel. */
  readonly title: MessageRef;
  /** Loads the panel component: `() => import('./name-panel').then((m) => m.NamePanel)`. */
  readonly component: () => Type<unknown> | Promise<Type<unknown>>;
  /** Inputs for the component, typically the signals holding the wizard's data. */
  readonly inputs?: Readonly<Record<string, unknown>>;
  /**
   * Returns the error that keeps the user on this panel, or `null` when it is valid. Read
   * signals so that Next and Finish follow the data.
   */
  readonly validate?: () => MessageRef | null;
  /** Finish may be pressed on this panel although later panels follow. */
  readonly finishable?: boolean;
}

/** A panel, or a nested wizard whose panels are inserted in its place. */
export type WizardStep = WizardPanel | WizardDescriptor;

/** Lets a wizard's finish report progress and notice cancellation. */
export interface WizardProgress {
  /** Aborted when the user cancels while the wizard finishes. */
  readonly signal: AbortSignal;
  /** Shows `message` and, if given, a determinate fraction from 0 to 1. */
  report(message: MessageRef, fraction?: number): void;
}

/** Options of a {@link WizardDescriptor}. */
export interface WizardOptions<R> {
  readonly title: MessageRef;
  /**
   * The panels in order. Read signals to branch: the list is recomputed as the data changes, and
   * the steps side bar follows.
   */
  readonly panels: () => readonly WizardStep[];
  /**
   * Runs when the user presses Finish. It may be async and report progress. Throwing keeps the
   * wizard open with the error; the wizard resolves with the returned value.
   */
  readonly finish: (progress: WizardProgress) => R | Promise<R>;
  /** The panels' parent injector. Default: the displayer's. */
  readonly injector?: Injector;
  /** CSS width. Default `'640px'`. */
  readonly width?: string;
}

/**
 * A wizard: an ordered, possibly branching list of panels with a steps side bar, Back, Next,
 * Finish and Cancel, and an async finish with progress. The `WizardDescriptor` equivalent. Run
 * it with `DialogDisplayer.runWizard()`.
 *
 * The wizard's data lives in signals owned by whoever builds the wizard. Panels receive them as
 * inputs and validate against them.
 *
 * @example
 * const kind = signal<'business' | 'person'>('business');
 * const name = signal('');
 * const wizard = new WizardDescriptor({
 *   title: 'New Customer',
 *   panels: () => [
 *     { id: 'kind', title: 'Kind', component: kindPanel, inputs: { kind } },
 *     kind() === 'business'
 *       ? { id: 'company', title: 'Company', component: companyPanel, inputs: { name },
 *           validate: () => (name() ? null : 'Enter the company name.') }
 *       : { id: 'person', title: 'Person', component: personPanel, inputs: { name } },
 *   ],
 *   finish: async (progress) => repository.create({ kind: kind(), name: name() }),
 * });
 */
export class WizardDescriptor<R = unknown> {
  readonly title: WritableSignal<MessageRef>;
  /** The panels, with nested wizards expanded. */
  readonly panels: Signal<readonly WizardPanel[]>;
  readonly injector: Injector | undefined;
  readonly width: string;
  private readonly finishHandler: (progress: WizardProgress) => R | Promise<R>;

  constructor(options: WizardOptions<R>) {
    this.title = signal(options.title);
    this.panels = computed(() => flatten(options.panels()));
    this.injector = options.injector;
    this.width = options.width ?? '640px';
    this.finishHandler = options.finish;
  }

  /** Runs the wizard's finish. */
  async finish(progress: WizardProgress): Promise<R> {
    return this.finishHandler(progress);
  }
}

function flatten(steps: readonly WizardStep[]): readonly WizardPanel[] {
  return steps.flatMap((step) => (step instanceof WizardDescriptor ? step.panels() : [step]));
}

/**
 * What a panel component can `inject()`: its panel, and signals for the notification line and
 * for validity that the panel's `validate` cannot express (for example while it loads).
 * The context lives as long as the wizard, so it survives Back and Next.
 */
export class WizardPanelContext {
  /** Set to `false` to disable Next and Finish. */
  readonly valid = signal(true);
  readonly warning = signal<MessageRef | null>(null);
  readonly info = signal<MessageRef | null>(null);

  constructor(
    readonly panel: WizardPanel,
    readonly wizard: WizardDescriptor,
  ) {}
}
