import { Dialog } from '@angular/cdk/dialog';
import { NgComponentOutlet } from '@angular/common';
import {
  booleanAttribute,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  signal,
  Signal,
  Type,
  untracked,
} from '@angular/core';
import { I18nService, msg } from '@meridian/core';
import { findProperty, Node, Property } from '@meridian/nodes';
import { Icon, IconButton } from '@meridian/ui';
import { ExplorerManager } from '../explorer-manager';
import { CustomEditorDialog } from './custom-editor-dialog';
import { PropertyEditorContext, PropertyEditorRegistry } from './property-editor';

/** How the property sheet orders properties. */
export type PropertySheetSort = 'category' | 'name';

interface SheetEntry extends PropertyEditorContext {
  readonly description: Signal<string>;
  readonly labelId: string;
}

interface SheetGroup {
  readonly id: string;
  readonly label: Signal<string>;
  readonly entries: readonly SheetEntry[];
}

let nextSheet = 0;

/**
 * The property sheet: the properties of the given nodes, or of the {@link ExplorerManager}'s
 * selection, with an editor for each. With several nodes it shows the properties they share
 * (same id and type) and marks values that differ; a change applies to every node.
 *
 * Properties are grouped by property set (category) or listed alphabetically. The description
 * area shows the focused property's description and any error.
 */
@Component({
  selector: 'mp-property-sheet',
  imports: [NgComponentOutlet, Icon, IconButton],
  template: `
    <div class="mp-sheet-toolbar" role="toolbar" [attr.aria-label]="label() || sheetLabel()">
      <button
        mpIconButton
        type="button"
        icon="properties"
        [label]="byCategory()"
        [pressed]="sortMode() === 'category'"
        (click)="sortMode.set('category')"
      ></button>
      <button
        mpIconButton
        type="button"
        icon="arrow-down"
        [label]="byName()"
        [pressed]="sortMode() === 'name'"
        (click)="sortMode.set('name')"
      ></button>
    </div>
    <div class="mp-sheet-body">
      @if (shown().length === 0) {
        <p class="mp-sheet-empty">{{ noSelection() }}</p>
      } @else if (groups().length === 0) {
        <p class="mp-sheet-empty">{{ noProperties() }}</p>
      } @else {
        <table class="mp-sheet" [attr.aria-label]="label() || sheetLabel()">
          @for (group of groups(); track group.id) {
            <tbody>
              @if (sortMode() === 'category') {
                <tr class="mp-category">
                  <th colspan="2" scope="colgroup">
                    <button
                      type="button"
                      class="mp-category-toggle"
                      [attr.aria-expanded]="!collapsed().has(group.id)"
                      (click)="toggleCategory(group.id)"
                    >
                      <mp-icon
                        [name]="collapsed().has(group.id) ? 'chevron-right' : 'chevron-down'"
                      />
                      {{ group.label() }}
                    </button>
                  </th>
                </tr>
              }
              @if (sortMode() === 'name' || !collapsed().has(group.id)) {
                @for (entry of group.entries; track entry.inputId) {
                  <tr
                    class="mp-property"
                    [class.mp-current]="current() === entry"
                    [attr.data-property]="entry.property.id"
                    (focusin)="current.set(entry)"
                    (click)="current.set(entry)"
                  >
                    <th scope="row" class="mp-name">
                      <label [id]="entry.labelId" [for]="entry.inputId">{{ entry.label() }}</label>
                    </th>
                    <td class="mp-value">
                      @if (editorOf(entry); as editor) {
                        <ng-container *ngComponentOutlet="editor; inputs: { context: entry }" />
                      } @else {
                        <span [id]="entry.inputId" class="mp-value-text">{{ text(entry) }}</span>
                      }
                      @if (entry.property.customEditor && !entry.readOnly()) {
                        <button
                          type="button"
                          class="mp-custom"
                          [attr.aria-label]="customLabel(entry)"
                          [attr.title]="customLabel(entry)"
                          (click)="openCustomEditor(entry)"
                        >
                          …
                        </button>
                      }
                    </td>
                  </tr>
                }
              }
            </tbody>
          }
        </table>
      }
    </div>
    @if (showDescription()) {
      <div class="mp-description" [id]="descriptionId" aria-live="polite">
        @if (current(); as entry) {
          <strong>{{ entry.label() }}</strong>
          @if (entry.description()) {
            <p>{{ entry.description() }}</p>
          }
          @if (entry.error(); as error) {
            <p class="mp-error" role="alert">{{ error }}</p>
          }
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      min-block-size: 0;
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
    }
    .mp-sheet-toolbar {
      display: flex;
      flex: none;
      gap: var(--mp-space-1);
      padding: var(--mp-space-1);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .mp-sheet-body {
      flex: 1 1 auto;
      min-block-size: 0;
      overflow: auto;
    }
    .mp-sheet-empty {
      margin: 0;
      padding: var(--mp-space-3);
      color: var(--mp-color-text-muted);
    }
    .mp-sheet {
      inline-size: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    .mp-category th {
      padding: 0;
      text-align: start;
      background: var(--mp-color-chrome);
    }
    .mp-category-toggle {
      display: flex;
      align-items: center;
      gap: var(--mp-space-1);
      inline-size: 100%;
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-1);
      font: inherit;
      font-weight: 600;
      color: inherit;
      text-align: start;
      background: none;
      border: 0;
    }
    .mp-category-toggle:focus-visible,
    .mp-custom:focus-visible {
      outline: 2px solid var(--mp-color-focus);
      outline-offset: -2px;
    }
    .mp-property th,
    .mp-property td {
      block-size: var(--mp-control-height);
      padding-block: 0;
      border-block-end: 1px solid var(--mp-color-border);
    }
    .mp-property.mp-current th {
      background: var(--mp-color-selected);
    }
    .mp-name {
      inline-size: 40%;
      padding-inline: var(--mp-space-4) var(--mp-space-2);
      overflow: hidden;
      font-weight: normal;
      text-align: start;
      text-overflow: ellipsis;
      white-space: nowrap;
      border-inline-end: 1px solid var(--mp-color-border);
    }
    .mp-value {
      padding-inline: var(--mp-space-1);
    }
    .mp-value:has(.mp-custom) {
      display: flex;
      align-items: center;
    }
    .mp-value-text {
      color: var(--mp-color-text-muted);
    }
    .mp-custom {
      flex: none;
      min-inline-size: var(--mp-control-height);
      font: inherit;
      color: inherit;
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
    }
    .mp-description {
      flex: none;
      min-block-size: 4.5em;
      padding: var(--mp-space-2);
      overflow: auto;
      border-block-start: 1px solid var(--mp-color-border);
    }
    .mp-description p {
      margin: var(--mp-space-1) 0 0;
    }
    .mp-error {
      color: var(--mp-color-danger);
    }
  `,
})
export class PropertySheet {
  private readonly i18n = inject(I18nService);
  private readonly editors = inject(PropertyEditorRegistry);
  private readonly dialog = inject(Dialog);
  private readonly manager = inject(ExplorerManager, { optional: true });
  private readonly id = `mp-sheet-${String(++nextSheet)}`;
  protected readonly descriptionId = `${this.id}-description`;

  /** The nodes to show. Without it, the sheet shows the enclosing ExplorerManager's selection. */
  readonly nodes = input<readonly Node[] | null>(null);
  readonly sortMode = model<PropertySheetSort>('category');
  readonly showDescription = input(true, { transform: booleanAttribute });
  /** The accessible name. */
  readonly label = input('');

  protected readonly collapsed = signal<ReadonlySet<string>>(new Set());

  protected readonly sheetLabel = this.i18n.text(msg('meridian.explorer.propertySheet'));
  protected readonly byCategory = this.i18n.text(msg('meridian.explorer.byCategory'));
  protected readonly byName = this.i18n.text(msg('meridian.explorer.byName'));
  protected readonly noSelection = this.i18n.text(msg('meridian.explorer.noSelection'));
  protected readonly noProperties = this.i18n.text(msg('meridian.explorer.noProperties'));

  protected readonly shown = computed(() => this.nodes() ?? this.manager?.selectedNodes() ?? []);

  private readonly cache = new Map<string, SheetEntry>();

  /** The property whose description is shown. A new selection clears it. */
  protected readonly current = linkedSignal<readonly Node[], SheetEntry | null>({
    source: this.shown,
    computation: () => null,
  });

  /** The shared properties by category, as editor contexts. */
  private readonly categories = computed((): readonly SheetGroup[] => {
    const nodes = this.shown();
    const [first, ...rest] = nodes;
    if (!first) return [];
    const restSets = rest.map((n) => n.propertySets());
    const used = new Set<string>();
    const groups = first.propertySets().map((set) => ({
      id: set.id,
      label: this.i18n.text(set.displayName),
      entries: set.properties.flatMap((property): SheetEntry[] => {
        if (property.hidden) return [];
        const others = restSets.map((sets) => findProperty(sets, property.id));
        if (others.some((p) => p?.type !== property.type || p.hidden)) return [];
        const all: [Property, ...Property[]] = [
          property,
          ...others.filter((p): p is Property => p !== null),
        ];
        const entry = this.entry(set.id, all);
        used.add(entry.inputId);
        return [entry];
      }),
    }));
    for (const id of [...this.cache.keys()]) {
      if (!used.has(this.cache.get(id)?.inputId ?? '')) this.cache.delete(id);
    }
    return groups.filter((g) => g.entries.length > 0);
  });

  protected readonly groups = computed((): readonly SheetGroup[] => {
    const categories = this.categories();
    if (this.sortMode() === 'category') return categories;
    const entries = categories
      .flatMap((g) => g.entries)
      .sort((a, b) => a.label().localeCompare(b.label()));
    return entries.length > 0 ? [{ id: 'all', label: this.sheetLabel, entries }] : [];
  });

  /** Collapses or expands a category. */
  toggleCategory(id: string): void {
    this.collapsed.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected editorOf(entry: SheetEntry): Type<unknown> | null {
    return this.editors.editor(entry.property.type)();
  }

  protected text(entry: SheetEntry): string {
    const value = entry.value();
    return value === undefined
      ? this.i18n.format(msg('meridian.explorer.mixed'))
      : entry.property.format(value);
  }

  protected customLabel(entry: SheetEntry): string {
    return this.i18n.format(msg('meridian.explorer.editValue', { name: entry.label() }));
  }

  protected async openCustomEditor(entry: SheetEntry): Promise<void> {
    const load = entry.property.customEditor;
    if (!load) return;
    const component = await load();
    this.dialog.open(CustomEditorDialog, {
      data: { context: entry, component },
      ariaLabelledBy: `${entry.inputId}-dialog-title`,
      panelClass: 'mp-custom-editor-panel',
      hasBackdrop: true,
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      minWidth: 320,
    });
  }

  /** One editor context per category and property id, kept while the same properties show. */
  private entry(category: string, properties: readonly [Property, ...Property[]]): SheetEntry {
    const key = `${category}/${properties[0].id}`;
    const cached = this.cache.get(key);
    if (
      cached?.properties.length === properties.length &&
      cached.properties.every((p, i) => p === properties[i])
    ) {
      return cached;
    }
    const entry = untracked(() => this.createEntry(key, properties));
    this.cache.set(key, entry);
    return entry;
  }

  private createEntry(key: string, properties: readonly [Property, ...Property[]]): SheetEntry {
    const [property] = properties;
    const error = signal<string | null>(null);
    const values = computed(() => properties.map((p) => p.value()));
    const mixed = computed(() => {
      const [head, ...tail] = values();
      return tail.some((v) => !sameValue(v, head));
    });
    const inputId = `${this.id}-${key.replace(/[^\w-]/g, '_')}`;
    const label = this.i18n.text(property.displayName);
    return {
      property,
      properties,
      value: computed(() => (mixed() ? undefined : values()[0])),
      mixed,
      readOnly: computed(() => properties.some((p) => p.readOnly())),
      label,
      description: property.description ? this.i18n.text(property.description) : signal(''),
      inputId,
      labelId: `${inputId}-label`,
      descriptionId: this.descriptionId,
      error: error.asReadonly(),
      commit: async (value: unknown) => {
        try {
          for (const p of properties) await p.setValue(value);
          error.set(null);
          return true;
        } catch (failure) {
          const reason = failure instanceof Error ? failure.message : String(failure);
          const what = this.i18n.format(msg('meridian.explorer.setFailed', { name: label() }));
          error.set(`${what} ${reason}`);
          return false;
        }
      },
      invalid: (message: string | null) => {
        error.set(message);
      },
    };
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return Object.is(a, b);
}
