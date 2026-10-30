import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  afterNextRender,
  Component,
  computed,
  Directive,
  effect,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
  Type,
  untracked,
  ViewContainerRef,
} from '@angular/core';
import { MnemonicLabelText } from '@meridian/actions';
import { I18nService, LogService, ModuleManager, msg } from '@meridian/core';
import { DialogMnemonics, MnemonicButton } from '@meridian/dialogs';
import { Button, Icon } from '@meridian/ui';
import { isOptionsPanel, OptionsPanel } from './options-registry';
import { OptionsDialogData, OptionsPanelInfo } from './options-types';

/** Creates a panel component in place and reports its instance. */
@Directive({ selector: '[mpOptionsPanelHost]' })
export class OptionsPanelHost implements OnInit {
  readonly mpOptionsPanelHost = input.required<Type<unknown>>();
  readonly injector = input.required<Injector>();
  readonly created = output<unknown>();
  private readonly container = inject(ViewContainerRef);

  ngOnInit(): void {
    const ref = this.container.createComponent(this.mpOptionsPanelHost(), {
      injector: this.injector(),
    });
    this.created.emit(ref.instance);
  }
}

interface LoadedPanel {
  readonly path: string;
  readonly component: Type<unknown>;
  readonly injector: Injector;
}

/**
 * The Options dialog: categories on the left, the category's panels as tabs, a search box that
 * filters both by name and keywords, and OK, Cancel and Apply over every panel shown (the
 * shared transaction). Panels load when first shown.
 */
@Component({
  selector: 'mp-options-dialog',
  imports: [Button, Icon, OptionsPanelHost, MnemonicButton, MnemonicLabelText],
  hostDirectives: [DialogMnemonics],
  template: `
    <div class="header">
      <h2 id="mp-options-title">{{ text('meridian.options.title') }}</h2>
      <input
        type="search"
        class="search"
        [attr.aria-label]="text('meridian.options.search')"
        [placeholder]="text('meridian.options.search')"
        [value]="query()"
        (input)="setQuery($event)"
      />
    </div>
    <div class="layout">
      <div
        class="categories"
        role="tablist"
        aria-orientation="vertical"
        [attr.aria-label]="text('meridian.options.categories')"
      >
        @for (category of categories(); track category.id; let i = $index) {
          <button
            type="button"
            role="tab"
            class="category"
            [id]="'mp-options-category-' + category.id"
            [attr.aria-selected]="category.id === currentCategory()?.id"
            [tabindex]="category.id === currentCategory()?.id ? 0 : -1"
            (click)="selectCategory(category.id)"
            (keydown)="onCategoryKey($event, i)"
          >
            <mp-icon [name]="category.icon ?? 'properties'" />
            <span>{{ category.displayName }}</span>
          </button>
        }
      </div>
      <div class="content">
        @if (currentCategory(); as category) {
          @if (panels().length > 1) {
            <div class="tabs" role="tablist" [attr.aria-label]="category.displayName">
              @for (panel of panels(); track panel.path) {
                <button
                  type="button"
                  role="tab"
                  class="tab"
                  [attr.aria-selected]="panel.path === currentPanel()?.path"
                  [tabindex]="panel.path === currentPanel()?.path ? 0 : -1"
                  (click)="selectPanel(panel.path)"
                >
                  {{ panel.displayName }}
                </button>
              }
            </div>
          }
        } @else {
          <p class="empty">{{ noMatch() }}</p>
        }
        @for (panel of loaded(); track panel.path) {
          <section
            class="panel"
            role="tabpanel"
            [attr.aria-label]="labelOf(panel.path)"
            [hidden]="panel.path !== currentPanel()?.path"
          >
            <ng-container
              [mpOptionsPanelHost]="panel.component"
              [injector]="panel.injector"
              (created)="register(panel.path, $event)"
            />
          </section>
        }
      </div>
    </div>
    <div class="line" aria-live="polite">
      @if (error(); as message) {
        <span class="error">{{ message }}</span>
      }
    </div>
    <div class="buttons">
      <button
        mpButton
        variant="primary"
        type="button"
        [disabled]="busy() || !valid()"
        (click)="ok()"
      >
        {{ text('meridian.dialogs.ok') }}
      </button>
      <button mpButton type="button" [disabled]="busy()" (click)="cancel()">
        {{ text('meridian.dialogs.cancel') }}
      </button>
      <button
        mpButton
        type="button"
        [disabled]="busy() || !changed() || !valid()"
        [mpMnemonic]="text('meridian.options.apply')"
        (click)="apply()"
      >
        <mp-mnemonic-label [label]="text('meridian.options.apply')" />
      </button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      font-family: var(--mp-font-family);
      font-size: var(--mp-font-size);
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
      box-shadow: var(--mp-shadow-popup);
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--mp-space-4);
      padding: var(--mp-space-3) var(--mp-space-4);
      background: var(--mp-color-chrome);
      border-block-end: 1px solid var(--mp-color-border);
    }
    h2 {
      margin: 0;
      font-size: inherit;
      font-weight: 600;
    }
    input {
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    .search {
      inline-size: 220px;
    }
    .layout {
      display: flex;
      flex: 1;
      min-block-size: 0;
    }
    .categories {
      display: flex;
      flex: 0 0 170px;
      flex-direction: column;
      padding: var(--mp-space-2);
      background: var(--mp-color-background);
      border-inline-end: 1px solid var(--mp-color-border);
    }
    .category {
      display: flex;
      align-items: center;
      gap: var(--mp-space-3);
      padding: var(--mp-space-2) var(--mp-space-3);
      font: inherit;
      color: inherit;
      text-align: start;
      background: transparent;
      border: 0;
      border-radius: var(--mp-radius);
    }
    .category[aria-selected='true'] {
      background: var(--mp-color-selected);
    }
    .content {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-inline-size: 0;
    }
    .tabs {
      display: flex;
      padding-inline: var(--mp-space-3);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .tab {
      padding: var(--mp-space-2) var(--mp-space-3);
      font: inherit;
      color: var(--mp-color-text-muted);
      background: transparent;
      border: 0;
      border-block-end: 2px solid transparent;
    }
    .tab[aria-selected='true'] {
      color: var(--mp-color-text);
      border-block-end-color: var(--mp-color-accent);
    }
    .panel {
      flex: 1;
      overflow: auto;
      padding: var(--mp-space-4);
    }
    .panel[hidden] {
      display: none;
    }
    .empty {
      padding: var(--mp-space-4);
      color: var(--mp-color-text-muted);
    }
    .line {
      min-block-size: 1.5em;
      padding: var(--mp-space-2) var(--mp-space-4) 0;
    }
    .error {
      color: var(--mp-color-danger);
    }
    .buttons {
      display: flex;
      justify-content: flex-end;
      gap: var(--mp-space-3);
      padding: var(--mp-space-3) var(--mp-space-4) var(--mp-space-4);
    }
    .buttons button {
      min-inline-size: 76px;
    }
  `,
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class OptionsDialog {
  private readonly data = inject<OptionsDialogData>(DIALOG_DATA);
  private readonly ref = inject(DialogRef);
  private readonly service = this.data.source;
  private readonly modules = inject(ModuleManager);
  private readonly i18n = inject(I18nService);
  private readonly logger = inject(LogService).forSource('meridian.options');
  private readonly injector = inject(Injector);
  private readonly instances = signal<ReadonlyMap<string, OptionsPanel>>(new Map());
  private readonly loadedPanels = signal<readonly LoadedPanel[]>([]);
  private readonly categoryId = signal<string | null>(null);
  private readonly panelPaths = signal<ReadonlyMap<string, string>>(new Map());

  /** The search text. */
  readonly query = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  protected readonly loaded = this.loadedPanels.asReadonly();

  private readonly matches = computed(() => this.service.search(this.query()));

  /** The categories with matching panels. */
  readonly categories = computed(() => {
    const matching = new Set(this.matches().map((p) => p.path));
    return this.service
      .categories()
      .map((c) => ({ ...c, panels: c.panels.filter((p) => matching.has(p.path)) }))
      .filter((c) => c.panels.length > 0);
  });

  readonly currentCategory = computed(() => {
    const categories = this.categories();
    return categories.find((c) => c.id === this.categoryId()) ?? categories[0] ?? null;
  });

  protected readonly panels = computed(() => this.currentCategory()?.panels ?? []);

  readonly currentPanel = computed((): OptionsPanelInfo | null => {
    const category = this.currentCategory();
    if (!category) return null;
    const chosen = this.panelPaths().get(category.id);
    return category.panels.find((p) => p.path === chosen) ?? category.panels[0] ?? null;
  });

  /** Whether any shown panel has edits. */
  readonly changed = computed(() => [...this.instances().values()].some((p) => p.isChanged()));
  /** Whether every shown panel's edits are valid. */
  readonly valid = computed(() => [...this.instances().values()].every((p) => p.isValid()));

  protected readonly noMatch = computed(() =>
    this.i18n.format(msg('meridian.options.noMatch', { query: this.query() })),
  );

  constructor() {
    const target = this.data.target;
    if (target) {
      const [category] = target.split('/');
      if (category) this.categoryId.set(category);
      if (target.includes('/') && category) {
        this.panelPaths.set(new Map([[category, target]]));
      }
    }
    effect(() => {
      const panel = this.currentPanel();
      if (panel) {
        untracked(() => {
          void this.load(panel);
        });
      }
    });
  }

  selectCategory(id: string): void {
    this.categoryId.set(id);
  }

  selectPanel(path: string): void {
    const category = path.split('/')[0] ?? '';
    this.panelPaths.update((paths) => new Map(paths).set(category, path));
  }

  /** Applies every changed panel. Resolves with whether all succeeded. */
  async apply(): Promise<boolean> {
    if (untracked(this.busy) || !untracked(this.valid)) return false;
    this.busy.set(true);
    this.error.set(null);
    try {
      for (const panel of untracked(this.instances).values()) {
        if (panel.isChanged()) await panel.apply();
      }
      return true;
    } catch (error) {
      this.logger.error('Applying the options failed.', error);
      this.error.set(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /** Applies and closes. */
  async ok(): Promise<void> {
    if (await this.apply()) this.ref.close();
  }

  /** Throws every edit away and closes. */
  cancel(): void {
    for (const panel of untracked(this.instances).values()) panel.cancel();
    this.ref.close();
  }

  protected text(key: string): string {
    return this.i18n.format(msg(key));
  }

  protected labelOf(path: string): string {
    return (
      this.service
        .categories()
        .flatMap((c) => c.panels)
        .find((p) => p.path === path)?.displayName ?? path
    );
  }

  protected setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected async register(path: string, instance: unknown): Promise<void> {
    if (!isOptionsPanel(instance)) {
      this.logger.warn(`The options panel ${path} does not implement OptionsPanel.`);
      return;
    }
    try {
      await instance.load();
    } catch (error) {
      this.logger.error(`Loading the options panel ${path} failed.`, error);
    }
    this.instances.update((all) => new Map(all).set(path, instance));
  }

  protected onCategoryKey(event: KeyboardEvent, index: number): void {
    const categories = untracked(this.categories);
    const next =
      event.key === 'ArrowDown'
        ? (index + 1) % categories.length
        : event.key === 'ArrowUp'
          ? (index - 1 + categories.length) % categories.length
          : null;
    const category = next === null ? undefined : categories[next];
    if (!category) return;
    event.preventDefault();
    this.selectCategory(category.id);
    const list = (event.currentTarget as HTMLElement).parentElement;
    afterNextRender(
      () => {
        list?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
      },
      { injector: this.injector },
    );
  }

  protected onEscape(event: Event): void {
    event.preventDefault();
    if (!untracked(this.busy)) this.cancel();
  }

  private async load(panel: OptionsPanelInfo): Promise<void> {
    if (untracked(this.loadedPanels).some((p) => p.path === panel.path)) return;
    const component = (await panel.entry.instance()) as Type<unknown>;
    if (untracked(this.loadedPanels).some((p) => p.path === panel.path)) return;
    const injector = Injector.create({
      providers: [],
      parent: this.modules.injectorFor(panel.entry),
    });
    this.loadedPanels.update((all) => [...all, { path: panel.path, component, injector }]);
  }
}
