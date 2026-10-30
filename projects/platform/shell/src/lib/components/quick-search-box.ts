import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  linkedSignal,
  resource,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { KeybindingService, QuickSearchItem, QuickSearchService } from '@meridian/actions';
import { Icon } from '@meridian/ui';
import { ShellUi } from '../shell-ui';

/**
 * The Quick Search box (`Ctrl+I`): searches every `QuickSearch` provider as you type and shows the
 * results grouped by provider. A combobox with a listbox popup, following the ARIA 1.2 pattern.
 */
@Component({
  selector: 'mp-quick-search',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, Icon],
  template: `
    <div class="box" cdkOverlayOrigin #origin="cdkOverlayOrigin">
      <mp-icon name="search" [size]="14" />
      <input
        #input
        type="search"
        role="combobox"
        aria-label="Quick Search"
        aria-autocomplete="list"
        aria-controls="mp-quick-search-results"
        [attr.aria-expanded]="open()"
        [attr.aria-activedescendant]="open() && active() ? optionId(activeIndex()) : null"
        [placeholder]="placeholder()"
        [value]="query()"
        (input)="onInput($event)"
        (keydown)="onKeydown($event)"
        (focus)="focused.set(true)"
        (blur)="focused.set(false)"
      />
    </div>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayMinWidth]="320"
    >
      <div
        class="results mp-menu"
        id="mp-quick-search-results"
        role="listbox"
        aria-label="Quick Search results"
      >
        @for (group of groups(); track group.providerId) {
          <div role="group" [attr.aria-label]="group.category">
            <div class="category" aria-hidden="true">{{ group.category }}</div>
            @for (item of group.items; track item.id) {
              <div
                role="option"
                tabindex="-1"
                class="mp-menu-item option"
                [id]="optionId(indexOf(item))"
                [attr.aria-selected]="item === active()"
                (mousedown)="$event.preventDefault()"
                (click)="run(item)"
                (keydown.enter)="run(item)"
              >
                <span>
                  @if (item.icon) {
                    <mp-icon [name]="item.icon" />
                  }
                </span>
                <span class="title">{{ item.title }}</span>
                <span class="mp-menu-shortcut">{{ item.shortcut ?? '' }}</span>
                <span></span>
              </div>
            }
          </div>
        } @empty {
          <div class="empty">{{ results.isLoading() ? 'Searching…' : 'No results' }}</div>
        }
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      padding-inline: var(--mp-space-2);
    }
    .box {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
      inline-size: 240px;
      block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      color: var(--mp-color-text-muted);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    .box:focus-within {
      border-color: var(--mp-color-focus);
    }
    input {
      flex: 1;
      min-inline-size: 0;
      font: inherit;
      color: var(--mp-color-text);
      background: none;
      border: 0;
      outline: none;
    }
    .results {
      max-block-size: 60vh;
      overflow: auto;
    }
    .category,
    .empty {
      padding: var(--mp-space-2) var(--mp-space-3);
      font-size: var(--mp-font-size-small);
      color: var(--mp-color-text-muted);
    }
    .option[aria-selected='true'] {
      background: var(--mp-color-selected);
    }
  `,
})
export class QuickSearchBox {
  private readonly search = inject(QuickSearchService);
  private readonly keys = inject(KeybindingService);
  private readonly ui = inject(ShellUi);
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  protected readonly query = signal('');
  protected readonly focused = signal(false);
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 2 },
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 2 },
  ];

  protected readonly results = resource({
    params: () => this.query().trim() || undefined,
    loader: ({ params, abortSignal }) =>
      this.search.search(params, { signal: abortSignal, limit: 6 }),
  });

  protected readonly groups = computed(() => (this.results.hasValue() ? this.results.value() : []));
  private readonly items = computed(() => this.groups().flatMap((g) => g.items));
  protected readonly activeIndex = linkedSignal({ source: this.items, computation: () => 0 });
  protected readonly active = computed(() => this.items()[this.activeIndex()] ?? null);
  protected readonly open = computed(() => this.focused() && this.query().trim() !== '');
  protected readonly placeholder = computed(() => {
    const shortcut = this.keys.shortcutFor('meridian.shell.quickSearch');
    return shortcut ? `Search (${shortcut})` : 'Search';
  });

  constructor() {
    // Focus at once when asked, so that keys typed right after the shortcut reach the box. An
    // effect would wait for the next change detection.
    let rendered = false;
    const focus = () => {
      if (!rendered) return;
      this.input().nativeElement.focus();
      this.input().nativeElement.select();
    };
    inject(DestroyRef).onDestroy(this.ui.attachQuickSearch(focus));
    const before = this.ui.quickSearchRequests();
    afterNextRender(() => {
      rendered = true;
      // A request made after the box was created but before it rendered.
      if (untracked(this.ui.quickSearchRequests) !== before) focus();
    });
  }

  protected optionId(index: number): string {
    return `mp-quick-search-option-${String(index)}`;
  }

  protected indexOf(item: QuickSearchItem): number {
    return this.items().indexOf(item);
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.items().length;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (count === 0) return;
        event.preventDefault();
        this.activeIndex.update((i) => (i + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);
        return;
      case 'Enter': {
        const item = this.active();
        if (!item) return;
        event.preventDefault();
        this.run(item);
        return;
      }
      case 'Escape':
        event.preventDefault();
        if (this.query()) this.query.set('');
        else this.input().nativeElement.blur();
        return;
    }
  }

  protected run(item: QuickSearchItem): void {
    this.query.set('');
    this.input().nativeElement.blur();
    void Promise.resolve(item.run());
  }
}
