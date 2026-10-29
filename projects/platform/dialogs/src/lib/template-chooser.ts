import { computed, Signal, signal, WritableSignal } from '@angular/core';
import { MessageRef, msg, ResolvedEntry } from '@meridian/core';
import { errorText } from './message-line';
import { WizardDescriptor } from './wizard';

/** A category of the New… wizard. */
export interface TemplateCategory {
  readonly id: string;
  readonly displayName: MessageRef;
  readonly templates: readonly ResolvedEntry[];
}

/** Where a {@link TemplateChooser} finds templates: the `WizardService`. */
export interface TemplateSource {
  readonly categories: Signal<readonly TemplateCategory[]>;
  create(entry: ResolvedEntry): Promise<WizardDescriptor>;
}

/** The state of the Choose Template panel. */
export class TemplateChooser {
  /** The selected category id. */
  readonly category: WritableSignal<string | null>;
  /** The selected template. */
  readonly template = signal<ResolvedEntry | null>(null);
  /** The selected template's wizard, once created. */
  readonly wizard = signal<WizardDescriptor | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly categories: Signal<readonly TemplateCategory[]>;
  readonly templates = computed(() => this.currentCategory()?.templates ?? []);

  constructor(
    private readonly service: TemplateSource,
    initialCategory?: string,
  ) {
    this.categories = service.categories;
    this.category = signal(initialCategory ?? null);
  }

  /** The current category: the selected one, else the first. */
  readonly currentCategory = computed(() => {
    const categories = this.categories();
    return categories.find((c) => c.id === this.category()) ?? categories[0] ?? null;
  });

  /** Why Next is disabled, or `null`. */
  readonly problem = computed((): MessageRef | null => {
    if (this.categories().length === 0) return msg('meridian.dialogs.noTemplates');
    if (this.loadError()) return this.loadError();
    if (!this.template()) return msg('meridian.dialogs.selectTemplate');
    if (this.loading() || !this.wizard()) return msg('meridian.dialogs.loadingTemplate');
    return null;
  });

  selectCategory(id: string): void {
    if (this.currentCategory()?.id === id) return;
    this.category.set(id);
    void this.selectTemplate(null);
  }

  /** Selects a template and creates its wizard. */
  async selectTemplate(entry: ResolvedEntry | null): Promise<void> {
    if (this.template()?.path === entry?.path) return;
    this.template.set(entry);
    this.wizard.set(null);
    this.loadError.set(null);
    if (!entry) return;
    this.loading.set(true);
    try {
      const wizard = await this.service.create(entry);
      if (this.template() === entry) this.wizard.set(wizard);
    } catch (error) {
      if (this.template() === entry) this.loadError.set(errorText(error));
    } finally {
      if (this.template() === entry) this.loading.set(false);
    }
  }
}
