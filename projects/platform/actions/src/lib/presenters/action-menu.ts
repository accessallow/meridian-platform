import { CdkMenu, CdkMenuItem, CdkMenuItemCheckbox, CdkMenuTrigger } from '@angular/cdk/menu';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output, viewChild } from '@angular/core';
import { Icon } from '@meridian/ui';
import { ActionService } from '../action-service';
import { KeybindingService } from '../keys/keybinding-service';
import {
  ActionMenuItem,
  CommandMenuItem,
  MenuItem,
  MenuModel,
  SubmenuMenuItem,
} from './menu-model';
import { MnemonicLabelText, parseMnemonic } from './mnemonic';
import { SubmenuAim } from './submenu-aim';

/**
 * A menu panel built on the CDK menu (keyboard navigation, typeahead, submenus, ARIA roles): the
 * items of a registry folder, or given items. Used for menubar menus, toolbar dropdowns and
 * context menus.
 */
@Component({
  selector: 'mp-action-menu',
  imports: [
    CdkMenu,
    CdkMenuItem,
    CdkMenuItemCheckbox,
    CdkMenuTrigger,
    Icon,
    MnemonicLabelText,
    NgTemplateOutlet,
    SubmenuAim,
  ],
  template: `
    <div cdkMenu mpSubmenuAim class="mp-menu" [attr.aria-label]="label() || null">
      @for (item of resolved(); track item.id) {
        @if (item.kind === 'separator') {
          <div class="mp-menu-separator" role="separator"></div>
        } @else if (item.kind === 'submenu') {
          <button
            type="button"
            cdkMenuItem
            class="mp-menu-item"
            #submenuTrigger="cdkMenuTriggerFor"
            [cdkMenuTriggerFor]="submenu"
            [cdkMenuTriggerData]="{ $implicit: item }"
            (pointerdown)="openOnPress = submenuTrigger.isOpen()"
            (click)="keepOpen(submenuTrigger)"
          >
            <ng-container
              *ngTemplateOutlet="
                content;
                context: { icon: item.icon, label: item.label(), shortcut: '', arrow: true }
              "
            />
          </button>
        } @else if (item.kind === 'action') {
          @if (item.state.checked() === null) {
            <button
              type="button"
              cdkMenuItem
              class="mp-menu-item"
              [attr.data-action]="item.action.id"
              [cdkMenuItemDisabled]="!item.state.enabled()"
              (cdkMenuItemTriggered)="run(item)"
            >
              <ng-container *ngTemplateOutlet="content; context: actionContext(item)" />
            </button>
          } @else {
            <button
              type="button"
              cdkMenuItemCheckbox
              class="mp-menu-item"
              [attr.data-action]="item.action.id"
              [cdkMenuItemChecked]="item.state.checked() === true"
              [cdkMenuItemDisabled]="!item.state.enabled()"
              (cdkMenuItemTriggered)="run(item)"
            >
              <ng-container *ngTemplateOutlet="content; context: actionContext(item)" />
            </button>
          }
        } @else if (item.kind === 'command') {
          @if (item.checked === undefined) {
            <button
              type="button"
              cdkMenuItem
              class="mp-menu-item"
              [cdkMenuItemDisabled]="item.disabled === true"
              (cdkMenuItemTriggered)="runCommand(item)"
            >
              <ng-container *ngTemplateOutlet="content; context: commandContext(item)" />
            </button>
          } @else {
            <button
              type="button"
              cdkMenuItemCheckbox
              class="mp-menu-item"
              [cdkMenuItemChecked]="item.checked"
              [cdkMenuItemDisabled]="item.disabled === true"
              (cdkMenuItemTriggered)="runCommand(item)"
            >
              <ng-container *ngTemplateOutlet="content; context: commandContext(item)" />
            </button>
          }
        }
      }
    </div>

    <ng-template
      #content
      let-icon="icon"
      let-label="label"
      let-shortcut="shortcut"
      let-checked="checked"
      let-arrow="arrow"
    >
      <span class="mp-menu-icon">
        @if (icon) {
          <mp-icon [name]="icon" />
        } @else if (checked) {
          <mp-icon name="check" />
        }
      </span>
      <span><mp-mnemonic-label [label]="label" /></span>
      <span class="mp-menu-shortcut">{{ shortcut }}</span>
      <span>
        @if (arrow) {
          <mp-icon name="chevron-right" [size]="12" />
        }
      </span>
    </ng-template>

    <ng-template #submenu let-item>
      <mp-action-menu
        [folder]="submenuFolder(item)"
        [items]="submenuItems(item)"
        [label]="plain(item.label())"
        (activated)="activated.emit()"
      />
    </ng-template>
  `,
  host: { style: 'display: contents' },
})
export class ActionMenu {
  private readonly model = inject(MenuModel);
  private readonly actions = inject(ActionService);
  private readonly keys = inject(KeybindingService);
  private readonly menu = viewChild(CdkMenu);

  /** The registry folder to show, e.g. `'Menu/Edit'`. */
  readonly folder = input<string | null>(null);
  /** Items to show instead of a folder. */
  readonly items = input<readonly MenuItem[] | null>(null);
  /** Accessible name of the menu. */
  readonly label = input('');
  /** Emits after an item was chosen, so a host can close the menu. */
  readonly activated = output();

  protected readonly resolved = computed(() => {
    const items = this.items();
    if (items) return items;
    const folder = this.folder();
    return folder ? this.model.items(folder)() : [];
  });

  /** Whether the submenu being clicked was already open (hovering opens submenus). */
  protected openOnPress = false;

  /** Moves focus to the first item. */
  focusFirst(): void {
    this.menu()?.focusFirstItem('keyboard');
  }

  /**
   * The CDK opens a submenu on hover and toggles it on click, so a click right after hovering
   * would close it again. Like desktop menus, clicking an open submenu's item keeps it open.
   */
  protected keepOpen(trigger: CdkMenuTrigger): void {
    const wasOpen = this.openOnPress;
    this.openOnPress = false;
    queueMicrotask(() => {
      if (wasOpen && !trigger.isOpen()) trigger.open();
    });
  }

  protected run(item: ActionMenuItem): void {
    void this.actions.perform(item.action);
    this.activated.emit();
  }

  protected runCommand(item: CommandMenuItem): void {
    void Promise.resolve(item.run());
    this.activated.emit();
  }

  protected actionContext(item: ActionMenuItem) {
    return {
      icon: item.icon,
      label: item.label(),
      shortcut: this.keys.shortcutFor(item.action.id) ?? '',
      checked: item.state.checked() === true,
      arrow: false,
    };
  }

  protected commandContext(item: CommandMenuItem) {
    return {
      icon: item.icon ?? null,
      label: item.label,
      shortcut: item.shortcut ?? '',
      checked: item.checked === true,
      arrow: false,
    };
  }

  /** A label without its mnemonic marker, for accessible names. */
  protected plain(label: string): string {
    return parseMnemonic(label).text;
  }

  protected submenuFolder(item: SubmenuMenuItem): string | null {
    return item.folder;
  }

  protected submenuItems(item: SubmenuMenuItem): readonly MenuItem[] | null {
    return item.items ? item.items() : null;
  }
}
