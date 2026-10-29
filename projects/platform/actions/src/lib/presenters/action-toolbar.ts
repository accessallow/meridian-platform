import { CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, computed, ElementRef, inject, input, signal } from '@angular/core';
import { Button, IconButton } from '@meridian/ui';
import { ActionService } from '../action-service';
import { KeybindingService } from '../keys/keybinding-service';
import { ActionMenu } from './action-menu';
import {
  ActionMenuItem,
  CommandMenuItem,
  MenuItem,
  MenuModel,
  SubmenuMenuItem,
} from './menu-model';
import { parseMnemonic } from './mnemonic';
import { PresenterOutlet } from './presenter-outlet';

/** Marks the focusable elements of a toolbar, including those of custom presenters. */
export const TOOLBAR_ITEM_ATTRIBUTE = 'data-mp-toolbar-item';

/**
 * A toolbar for a registry folder (e.g. `Toolbars/Edit`): icon buttons for actions, toggle
 * buttons for checkable actions, dropdowns for submenus, and custom presenters. Follows the
 * WAI-ARIA toolbar pattern: one tab stop, arrow keys move between items.
 */
@Component({
  selector: 'mp-action-toolbar',
  imports: [Button, IconButton, CdkMenuTrigger, ActionMenu, PresenterOutlet],
  template: `
    <div role="toolbar" class="toolbar" [attr.aria-label]="label() || null">
      @for (item of resolved(); track item.id) {
        @if (item.kind === 'separator') {
          <div class="separator" role="separator" aria-orientation="vertical"></div>
        } @else if (item.kind === 'action') {
          @if (item.icon) {
            <button
              type="button"
              mpIconButton
              data-mp-toolbar-item
              [attr.data-mp-item-id]="item.id"
              [attr.data-action]="item.action.id"
              [icon]="item.icon"
              [label]="text(item)"
              [tooltip]="tooltip(item)"
              [pressed]="item.state.checked()"
              [disabled]="!item.state.enabled()"
              [attr.tabindex]="tabIndex(item)"
              (click)="run(item)"
            ></button>
          } @else {
            <button
              type="button"
              mpButton
              variant="quiet"
              data-mp-toolbar-item
              [attr.data-mp-item-id]="item.id"
              [attr.data-action]="item.action.id"
              [attr.title]="tooltip(item)"
              [attr.aria-pressed]="item.state.checked()"
              [disabled]="!item.state.enabled()"
              [attr.tabindex]="tabIndex(item)"
              (click)="run(item)"
            >
              {{ text(item) }}
            </button>
          }
        } @else if (item.kind === 'submenu') {
          <button
            type="button"
            mpIconButton
            data-mp-toolbar-item
            [attr.data-mp-item-id]="item.id"
            [icon]="item.icon ?? 'chevron-down'"
            [label]="submenuLabel(item)"
            [attr.tabindex]="tabIndex(item)"
            [cdkMenuTriggerFor]="dropdown"
            [cdkMenuTriggerData]="{ $implicit: item }"
          ></button>
        } @else if (item.kind === 'command') {
          <button
            type="button"
            mpIconButton
            data-mp-toolbar-item
            [attr.data-mp-item-id]="item.id"
            [icon]="item.icon ?? 'missing'"
            [label]="item.label"
            [pressed]="item.checked ?? null"
            [disabled]="item.disabled === true"
            [attr.tabindex]="tabIndex(item)"
            (click)="runCommand(item)"
          ></button>
        } @else {
          <mp-presenter-outlet [load]="item.load" [inputs]="{ item }" />
        }
      }
    </div>

    <ng-template #dropdown let-item>
      <mp-action-menu
        [folder]="item.folder"
        [items]="item.items ? item.items() : null"
        [label]="submenuLabel(item)"
      />
    </ng-template>
  `,
  host: { '(keydown)': 'onKeydown($event)', '(focusin)': 'onFocusIn($event)' },
  styles: `
    :host {
      display: inline-flex;
    }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 1px;
      padding: var(--mp-space-1);
    }
    .separator {
      inline-size: 1px;
      block-size: calc(var(--mp-control-height) - 6px);
      margin-inline: var(--mp-space-2);
      background: var(--mp-color-border);
    }
  `,
})
export class ActionToolbar {
  private readonly model = inject(MenuModel);
  private readonly actions = inject(ActionService);
  private readonly keys = inject(KeybindingService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly focused = signal<string | null>(null);

  /** The registry folder, e.g. `'Toolbars/Edit'`. */
  readonly folder = input.required<string>();
  /** Accessible name of the toolbar. */
  readonly label = input('');

  protected readonly resolved = computed(() => this.model.items(this.folder(), 'toolbar')());

  /** The item that holds the single tab stop: the last focused one, else the first usable one. */
  private readonly tabStop = computed(() => {
    const usable = this.resolved().filter((item) => isUsable(item));
    const focused = this.focused();
    return usable.find((i) => i.id === focused)?.id ?? usable[0]?.id ?? null;
  });

  protected tabIndex(item: MenuItem): number {
    return item.id === this.tabStop() ? 0 : -1;
  }

  protected text(item: ActionMenuItem): string {
    return parseMnemonic(item.label()).text;
  }

  protected submenuLabel(item: SubmenuMenuItem): string {
    return parseMnemonic(item.label()).text;
  }

  protected tooltip(item: ActionMenuItem): string {
    const shortcut = this.keys.shortcutFor(item.action.id);
    return shortcut ? `${this.text(item)} (${shortcut})` : this.text(item);
  }

  protected run(item: ActionMenuItem): void {
    void this.actions.perform(item.action);
  }

  protected runCommand(item: CommandMenuItem): void {
    void Promise.resolve(item.run());
  }

  protected onFocusIn(event: FocusEvent): void {
    const id =
      event.target instanceof Element
        ? event.target.closest('[data-mp-item-id]')?.getAttribute('data-mp-item-id')
        : null;
    if (id) this.focused.set(id);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const items = this.items().filter((el) => !(el as HTMLButtonElement).disabled);
    const current = items.findIndex((el) => el === event.target);
    if (current === -1) return;
    const next =
      event.key === 'ArrowRight'
        ? (current + 1) % items.length
        : event.key === 'ArrowLeft'
          ? (current - 1 + items.length) % items.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : -1;
    if (next === -1) return;
    event.preventDefault();
    items[next]?.focus();
  }

  /** The toolbar's focusable elements, in order. */
  private items(): HTMLElement[] {
    return [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>(`[${TOOLBAR_ITEM_ATTRIBUTE}]`),
    ];
  }
}

function isUsable(item: MenuItem): boolean {
  switch (item.kind) {
    case 'separator':
    case 'presenter':
      return false;
    case 'action':
      return item.state.enabled();
    case 'command':
      return item.disabled !== true;
    case 'submenu':
      return true;
  }
}
