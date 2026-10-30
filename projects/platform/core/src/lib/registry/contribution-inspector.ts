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
import { LocalizedMessage } from '../i18n/message';
import { ContributionRegistry } from './contribution-registry';
import { ResolvedEntry } from './layer';

/** Scrolls its element into view whenever `mpInspectorReveal` becomes `true`. */
@Directive({ selector: '[mpInspectorReveal]' })
class Reveal {
  readonly mpInspectorReveal = input(false);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterRenderEffect({
      write: () => {
        // jsdom has no scrollIntoView.
        if (this.mpInspectorReveal() && 'scrollIntoView' in this.element) {
          this.element.scrollIntoView({ block: 'nearest' });
        }
      },
    });
  }
}

/** One folder as the inspector lists it. */
interface FolderRow {
  readonly path: string;
  /** The path up to and including the last `/`, shown muted. */
  readonly parent: string;
  readonly name: string;
  /** The entries shown: all of them, or those whose id matches the filter. */
  readonly entries: readonly ResolvedEntry[];
}

/** Rows a PageUp or PageDown moves in the folder list. */
const PAGE = 10;

let nextInspector = 0;

/**
 * Developer view of the merged registry: the equivalent of browsing the System FileSystem in
 * NetBeans. The folders are on the left with their entry counts; the selected folder's entries
 * are on the right, in order, with their positions, the modules that contributed them, links,
 * lazy code and attributes. The filter matches folder paths and entry ids. The window system
 * registers it as a view when the platform runs with `debug: true`.
 *
 * It lives in `@meridian/core`, below the UI library, so it styles itself with the theme's CSS
 * custom properties only.
 */
@Component({
  selector: 'mp-contribution-inspector',
  imports: [Reveal],
  template: `
    <div class="bar">
      <input
        type="search"
        class="filter"
        aria-label="Filter folders and entries"
        placeholder="Filter folders and entries"
        [value]="filter()"
        (input)="onFilter($event)"
      />
      <span class="summary" aria-live="polite">{{ summary() }}</span>
    </div>
    <div class="panes">
      <div class="folders">
        @if (folders().length) {
          <div
            class="list"
            role="listbox"
            tabindex="0"
            aria-label="Folders"
            [attr.aria-activedescendant]="selectedIndex() < 0 ? null : optionId(selectedIndex())"
            (keydown)="onFolderKey($event)"
          >
            @for (folder of folders(); track folder.path; let i = $index) {
              <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- The listbox owns the focus (aria-activedescendant) and handles the keyboard for its options. -->
              <div
                role="option"
                class="folder"
                [id]="optionId(i)"
                [attr.aria-selected]="i === selectedIndex()"
                [mpInspectorReveal]="i === selectedIndex()"
                (click)="select(folder.path)"
              >
                <!-- Kept on one line: whitespace would show between the parent and the name. -->
                <!-- prettier-ignore -->
                <span class="path"><span class="parent">{{ folder.parent }}</span>{{ folder.name }}</span>
                <span class="count">{{ folder.entries.length }}</span>
              </div>
            }
          </div>
        } @else {
          <p class="empty">No folders match.</p>
        }
      </div>
      <!-- Focusable so that keyboard users can scroll a long table. -->
      <section class="entries" tabindex="0" [attr.aria-labelledby]="headingId">
        @if (selected(); as folder) {
          <h3 [id]="headingId">
            {{ folder.path }} <span class="muted">{{ entryCount(folder.entries.length) }}</span>
          </h3>
          @if (folder.entries.length === 0) {
            <p class="empty">No visible entries.</p>
          } @else {
            <table [attr.aria-labelledby]="headingId">
              <thead>
                <tr>
                  <th scope="col">Id</th>
                  <th scope="col" class="number">Position</th>
                  <th scope="col">Contributed by</th>
                  <th scope="col">Links to</th>
                  <th scope="col">Code</th>
                  <th scope="col">Attributes</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of folder.entries; track entry.id) {
                  <tr>
                    <td class="mono id">{{ entry.id }}</td>
                    <td class="number">{{ entry.position ?? '' }}</td>
                    <td>
                      @for (contributor of entry.contributors; track $index) {
                        <span class="chip">{{ contributor }}</span>
                      }
                    </td>
                    <td class="mono id">{{ entry.ref ?? '' }}</td>
                    <td>{{ entry.hasInstance ? 'Lazy' : '' }}</td>
                    <td>
                      @if (attributes(entry); as attrs) {
                        <dl class="attrs">
                          @for (attr of attrs; track attr.key) {
                            <div>
                              <dt>{{ attr.key }}</dt>
                              <dd>{{ attr.value }}</dd>
                            </div>
                          }
                        </dl>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        }
      </section>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      min-block-size: 0;
      font-size: var(--mp-font-size-small);
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
    }
    .bar {
      display: flex;
      align-items: center;
      gap: var(--mp-space-3);
      min-block-size: calc(var(--mp-control-height) + 4px);
      padding-inline: var(--mp-space-2);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .filter {
      flex: 0 1 280px;
      box-sizing: border-box;
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    .summary,
    .muted,
    .parent,
    .count,
    .empty {
      color: var(--mp-color-text-muted);
    }
    .panes {
      display: grid;
      flex: 1;
      grid-template-columns: minmax(180px, 28%) 1fr;
      min-block-size: 0;
    }
    .folders,
    .entries {
      min-block-size: 0;
      overflow: auto;
    }
    .folders {
      border-inline-end: 1px solid var(--mp-color-border);
    }
    .entries {
      outline: none;
    }
    .entries:focus-visible {
      box-shadow: inset 0 0 0 2px var(--mp-color-focus);
    }
    .list {
      padding-block: var(--mp-space-1);
      outline: none;
    }
    .list:focus-visible {
      box-shadow: inset 0 0 0 2px var(--mp-color-focus);
    }
    .folder {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
      padding: var(--mp-space-1) var(--mp-space-3);
      cursor: default;
      user-select: none;
    }
    .folder:hover {
      background: var(--mp-color-hover);
    }
    .folder[aria-selected='true'] {
      background: var(--mp-color-selected);
    }
    /* Muted text is not guaranteed to contrast with the selection; the theme checks only text. */
    .folder[aria-selected='true'] .parent,
    .folder[aria-selected='true'] .count {
      color: inherit;
    }
    .list:focus-visible .folder[aria-selected='true'] {
      outline: 1px solid var(--mp-color-focus);
      outline-offset: -1px;
    }
    .path {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .count {
      font-variant-numeric: tabular-nums;
    }
    .empty {
      margin: 0;
      padding: var(--mp-space-3);
    }
    h3 {
      margin: 0;
      padding: var(--mp-space-2) var(--mp-space-3);
      font-size: var(--mp-font-size);
      font-weight: 600;
    }
    h3 .muted {
      font-weight: 400;
      font-size: var(--mp-font-size-small);
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th {
      position: sticky;
      inset-block-start: 0;
      z-index: 1;
      padding: var(--mp-space-1) var(--mp-space-3);
      font-weight: 600;
      text-align: start;
      white-space: nowrap;
      background: var(--mp-color-chrome);
      border-block-end: 1px solid var(--mp-color-border);
    }
    td {
      padding: var(--mp-space-1) var(--mp-space-3);
      vertical-align: top;
      border-block-end: 1px solid var(--mp-color-border);
    }
    tbody tr:hover {
      background: var(--mp-color-hover);
    }
    .number {
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
    .mono,
    .attrs {
      font-family: var(--mp-font-family-mono);
    }
    .id {
      white-space: nowrap;
    }
    .chip {
      display: inline-block;
      margin: 0 var(--mp-space-1) var(--mp-space-1) 0;
      padding: 0 var(--mp-space-2);
      white-space: nowrap;
      background: var(--mp-color-chrome);
      border: 1px solid var(--mp-color-border);
      border-radius: 999px;
    }
    .attrs {
      margin: 0;
    }
    .attrs div {
      display: flex;
      gap: var(--mp-space-2);
    }
    .attrs dt {
      flex: none;
      color: var(--mp-color-text-muted);
    }
    .attrs dt::after {
      content: ':';
    }
    .attrs dd {
      margin: 0;
      min-inline-size: 0;
      overflow-wrap: break-word;
    }
  `,
})
export class ContributionInspector {
  private readonly registry = inject(ContributionRegistry);
  private readonly id = `mp-inspector-${String(++nextInspector)}`;
  protected readonly headingId = `${this.id}-heading`;

  /** Shows only folders whose path, or one of whose entry ids, contains this text. */
  readonly filter = signal('');
  /** The folder whose entries show; the first listed one until the user picks another. */
  private readonly chosen = signal<string | null>(null);

  protected readonly folders = computed((): FolderRow[] => {
    const text = this.filter().trim().toLowerCase();
    return this.registry.paths().flatMap((path) => {
      const all = this.registry.folder(path).entries();
      const pathMatches = !text || path.toLowerCase().includes(text);
      const entries = pathMatches ? all : all.filter((e) => e.id.toLowerCase().includes(text));
      if (!pathMatches && entries.length === 0) return [];
      const cut = path.lastIndexOf('/') + 1;
      return [{ path, parent: path.slice(0, cut), name: path.slice(cut), entries }];
    });
  });

  protected readonly selectedIndex = computed(() => {
    const folders = this.folders();
    const index = folders.findIndex((f) => f.path === this.chosen());
    return index >= 0 ? index : folders.length ? 0 : -1;
  });

  protected readonly selected = computed(() => this.folders()[this.selectedIndex()] ?? null);

  protected readonly summary = computed(() => {
    const folders = this.folders();
    const entries = folders.reduce((sum, f) => sum + f.entries.length, 0);
    return `${plural(folders.length, 'folder')}, ${plural(entries, 'entry', 'entries')}`;
  });

  /** Shows the entries of the folder at `path`. */
  select(path: string): void {
    this.chosen.set(path);
  }

  protected optionId(index: number): string {
    return `${this.id}-folder-${String(index)}`;
  }

  protected entryCount(count: number): string {
    return plural(count, 'entry', 'entries');
  }

  protected onFilter(event: Event): void {
    this.filter.set((event.target as HTMLInputElement).value);
  }

  /** Arrow keys, Home, End, PageUp and PageDown move the selection; it follows the focus. */
  protected onFolderKey(event: KeyboardEvent): void {
    const folders = untracked(this.folders);
    const index = untracked(this.selectedIndex);
    const last = folders.length - 1;
    const targets: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: last,
      PageDown: index + PAGE,
      PageUp: index - PAGE,
    };
    const target = targets[event.key];
    if (target === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const folder = folders[Math.min(last, Math.max(0, target))];
    if (folder) this.select(folder.path);
  }

  /** The attributes as key and value text, or `null` when there are none. */
  protected attributes(entry: ResolvedEntry): { key: string; value: string }[] | null {
    const attrs = Object.entries(entry.attrs).map(([key, value]) => ({
      key,
      value: describe(value),
    }));
    return attrs.length ? attrs : null;
  }
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

/**
 * A readable form of an attribute value: `msg('key')` for a message, JSON otherwise, or a note
 * for what JSON cannot show.
 */
function describe(value: unknown): string {
  if (typeof value === 'function') return 'ƒ()';
  if (value === undefined) return 'undefined';
  if (isMessage(value)) {
    const params = value.params ? `, ${describe(value.params)}` : '';
    return `msg('${value.key}'${params})`;
  }
  if (typeof value === 'symbol') return value.toString();
  try {
    return JSON.stringify(value);
  } catch {
    return '(not JSON)';
  }
}

function isMessage(value: unknown): value is LocalizedMessage {
  const message = value as Partial<LocalizedMessage> | null;
  return (
    typeof message === 'object' && message?.kind === 'message' && typeof message.key === 'string'
  );
}
