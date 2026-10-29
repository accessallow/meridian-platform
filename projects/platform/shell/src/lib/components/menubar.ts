import { CdkMenuBar, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  viewChild,
  viewChildren,
} from '@angular/core';
import {
  ActionMenu,
  MenuModel,
  MnemonicLabelText,
  parseMnemonic,
  SubmenuMenuItem,
} from '@meridian/actions';

/**
 * The menu bar, built from the `Menu` folder: each submenu entry (`Menu/File`, `Menu/Edit`…) is a
 * top-level menu. Keyboard: Alt plus a mnemonic opens that menu, F10 focuses the bar, and arrow
 * keys move between menus (CDK menu bar).
 */
@Component({
  selector: 'mp-menubar',
  imports: [CdkMenuBar, CdkMenuItem, CdkMenuTrigger, ActionMenu, MnemonicLabelText],
  template: `
    <div cdkMenuBar class="menubar" aria-label="Main menu">
      @for (menu of menus(); track menu.id) {
        <button
          type="button"
          cdkMenuItem
          class="menubar-item"
          [attr.data-menu]="name(menu)"
          [cdkMenuTriggerFor]="panel"
          [cdkMenuTriggerData]="{ $implicit: menu }"
        >
          <mp-mnemonic-label [label]="menu.label()" />
        </button>
      }
    </div>
    <ng-template #panel let-menu>
      <mp-action-menu [folder]="menu.folder" [label]="plain(menu)" />
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }
    .menubar {
      display: flex;
      padding-inline: var(--mp-space-2);
    }
    .menubar-item {
      padding: var(--mp-space-1) var(--mp-space-3);
      font: inherit;
      color: inherit;
      background: none;
      border: 0;
      border-radius: var(--mp-radius);
    }
    .menubar-item:hover,
    .menubar-item:focus,
    .menubar-item[aria-expanded='true'] {
      background: var(--mp-color-hover);
      outline: none;
    }
  `,
})
export class Menubar {
  private readonly model = inject(MenuModel);
  private readonly injector = inject(Injector);
  private readonly bar = viewChild.required(CdkMenuBar);
  private readonly triggers = viewChildren(CdkMenuTrigger);

  /** The top-level menus. */
  protected readonly menus = computed(() =>
    this.model
      .items('Menu')()
      .filter((item): item is SubmenuMenuItem => item.kind === 'submenu'),
  );

  /** The menu's name: `Edit` for `Menu/Edit`. */
  protected name(menu: SubmenuMenuItem): string {
    return menu.id.split('/').pop() ?? menu.id;
  }

  protected plain(menu: SubmenuMenuItem): string {
    return parseMnemonic(menu.label()).text;
  }

  /**
   * Handles menu-bar keys: Alt plus a mnemonic opens that menu, F10 focuses the bar. Returns
   * whether the key was used. The main window calls this before key bindings.
   */
  handleKey(event: KeyboardEvent): boolean {
    if (
      event.key === 'F10' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey
    ) {
      event.preventDefault();
      this.bar().focusFirstItem('keyboard');
      return true;
    }
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
    const letter = /^Key([A-Z])$/.exec(event.code)?.[1];
    if (!letter) return false;
    const index = this.menus().findIndex((m) => parseMnemonic(m.label()).mnemonic === letter);
    const trigger = this.triggers()[index];
    if (!trigger) return false;
    event.preventDefault();
    trigger.open();
    afterNextRender(() => trigger.getMenu()?.focusFirstItem('keyboard'), {
      injector: this.injector,
    });
    return true;
  }
}
