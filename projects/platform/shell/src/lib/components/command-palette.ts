import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import {
  ActionService,
  fuzzyMatch,
  KeybindingService,
  parseMnemonic,
  QuickSearchService,
} from '@meridian/actions';
import { Icon } from '@meridian/ui';

/** What the palette lists: enabled actions, or every key binding. */
export type CommandPaletteMode = 'actions' | 'shortcuts';

/** The data the palette is opened with. */
export interface CommandPaletteData {
  readonly mode: CommandPaletteMode;
}

interface Row {
  readonly id: string;
  readonly title: string;
  readonly icon?: string;
  readonly shortcut?: string;
  run(): void | Promise<void>;
}

/**
 * The command palette (`Ctrl+Shift+P`): type to filter, arrows to choose, Enter to run. In
 * `shortcuts` mode (`Ctrl+K Ctrl+S`) it lists every key binding instead.
 */
@Component({
  selector: 'mp-command-palette',
  imports: [Icon],
  template: `
    <div class="palette">
      <input
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded="true"
        aria-controls="mp-command-palette-list"
        [attr.aria-label]="label"
        [attr.aria-activedescendant]="rows().length ? 'mp-command-palette-' + activeIndex() : null"
        [placeholder]="placeholder"
        (input)="onInput($event)"
        (keydown)="onKeydown($event)"
      />
      <div id="mp-command-palette-list" class="list" role="listbox" [attr.aria-label]="label">
        @for (row of rows(); track row.id; let i = $index) {
          <div
            role="option"
            tabindex="-1"
            class="mp-menu-item row"
            [id]="'mp-command-palette-' + i"
            [attr.aria-selected]="i === activeIndex()"
            (mousedown)="$event.preventDefault()"
            (mousemove)="activeIndex.set(i)"
            (click)="choose(row)"
            (keydown.enter)="choose(row)"
          >
            <span>
              @if (row.icon) {
                <mp-icon [name]="row.icon" />
              }
            </span>
            <span>{{ row.title }}</span>
            <span class="mp-menu-shortcut">{{ row.shortcut ?? '' }}</span>
            <span></span>
          </div>
        } @empty {
          <div class="empty">{{ loading() ? 'Searching…' : 'No matching commands' }}</div>
        }
      </div>
    </div>
  `,
  styles: `
    .palette {
      display: flex;
      flex-direction: column;
      max-block-size: 60vh;
      font-family: var(--mp-font-family);
      font-size: var(--mp-font-size);
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
      box-shadow: var(--mp-shadow-popup);
    }
    input {
      margin: var(--mp-space-3);
      padding: var(--mp-space-2) var(--mp-space-3);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    .list {
      overflow: auto;
      padding-block-end: var(--mp-space-2);
    }
    .row[aria-selected='true'] {
      background: var(--mp-color-selected);
    }
    .empty {
      padding: var(--mp-space-3);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class CommandPalette {
  private readonly ref = inject(DialogRef);
  private readonly mode = inject<CommandPaletteData>(DIALOG_DATA).mode;
  private readonly search = inject(QuickSearchService);
  private readonly actions = inject(ActionService);
  private readonly keys = inject(KeybindingService);

  protected readonly label = this.mode === 'shortcuts' ? 'Keyboard shortcuts' : 'Command palette';
  protected readonly placeholder =
    this.mode === 'shortcuts' ? 'Filter keyboard shortcuts' : 'Type a command';
  protected readonly query = signal('');

  private readonly found = resource({
    params: () => (this.mode === 'actions' ? { query: this.query() } : undefined),
    loader: ({ params, abortSignal }) =>
      this.search.search(params.query, { providers: ['actions'], limit: 200, signal: abortSignal }),
  });

  protected readonly loading = computed(() => this.found.isLoading());

  protected readonly rows = computed((): readonly Row[] => {
    if (this.mode === 'shortcuts') return this.shortcutRows();
    const items = this.found.hasValue() ? this.found.value().flatMap((g) => g.items) : [];
    const rows = items.map((item) => ({ ...item }));
    return this.query().trim() ? rows : rows.sort((a, b) => a.title.localeCompare(b.title));
  });

  protected readonly activeIndex = linkedSignal({ source: this.rows, computation: () => 0 });

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.rows().length;
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && count > 0) {
      event.preventDefault();
      this.activeIndex.update((i) => (i + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);
    } else if (event.key === 'Enter') {
      const row = this.rows()[this.activeIndex()];
      if (!row) return;
      event.preventDefault();
      this.choose(row);
    }
  }

  protected choose(row: Row): void {
    // Close first, so focus returns before the command runs (it may move the focus itself).
    this.ref.close();
    void Promise.resolve(row.run());
  }

  private shortcutRows(): Row[] {
    const query = this.query();
    const rows: Row[] = [];
    for (const binding of this.keys.bindings()) {
      const registered = this.actions.find(binding.action);
      if (!registered) continue;
      const title = parseMnemonic(this.actions.state(registered.action).displayName()).text;
      const shortcut = this.keys.format(binding.keys);
      if (query.trim() && !fuzzyMatch(query, title) && !fuzzyMatch(query, shortcut)) continue;
      rows.push({
        id: binding.id,
        title: binding.scope ? `${title} (${binding.scope})` : title,
        shortcut,
        ...(registered.action.icon ? { icon: registered.action.icon } : {}),
        run: () => this.actions.perform(registered.action).then(() => undefined),
      });
    }
    return rows.sort((a, b) => a.title.localeCompare(b.title));
  }
}
