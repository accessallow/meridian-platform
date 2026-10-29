import { Component, computed, inject } from '@angular/core';
import { ActionToolbar, ContextMenuTrigger, toMenuItems } from '@meridian/actions';
import { ToolbarsService } from '../toolbars';

/**
 * The toolbar rows: every visible toolbar of the `Toolbars` folder. Right-clicking the area shows
 * a menu to show or hide toolbars and to reset them.
 */
@Component({
  selector: 'mp-toolbar-area',
  imports: [ActionToolbar, ContextMenuTrigger],
  template: `
    <div class="toolbars" [mpContextMenu]="menu()" mpContextMenuLabel="Toolbars">
      @for (toolbar of visible(); track toolbar.id) {
        <mp-action-toolbar
          [folder]="toolbar.folder"
          [label]="toolbar.label"
          [attr.data-toolbar]="toolbar.id"
        />
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      flex: 1;
      min-inline-size: 0;
    }
    .toolbars {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--mp-space-3);
      min-block-size: calc(var(--mp-control-height) + 4px);
      padding-inline: var(--mp-space-2);
    }
  `,
})
export class ToolbarArea {
  private readonly toolbars = inject(ToolbarsService);

  protected readonly visible = computed(() => this.toolbars.toolbars().filter((t) => t.visible));
  protected readonly menu = computed(() => toMenuItems(this.toolbars.menuItems('Reset Toolbars')));
}
