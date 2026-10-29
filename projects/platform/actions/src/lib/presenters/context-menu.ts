import {
  createCloseScrollStrategy,
  createFlexibleConnectedPositionStrategy,
  createOverlayRef,
  OverlayRef,
} from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { Directive, ElementRef, inject, Injectable, Injector, input } from '@angular/core';
import { ActionMenu } from './action-menu';
import { MenuItem } from './menu-model';

/** What a context menu shows: a registry folder path, or items. */
export type ContextMenuSource = string | readonly MenuItem[];

/** Options for {@link ContextMenuService.open}. */
export interface ContextMenuOptions {
  /** Accessible name of the menu. */
  readonly label?: string;
  /** Element to focus again when the menu closes. */
  readonly restoreFocus?: HTMLElement | null;
}

/**
 * Opens context menus: an {@link ActionMenu} at a point, in an overlay. One context menu is open
 * at a time; it closes when an item is chosen, on Escape, or on a click outside.
 */
@Injectable({ providedIn: 'root' })
export class ContextMenuService {
  private readonly injector = inject(Injector);
  private current: {
    readonly overlay: OverlayRef;
    readonly restoreFocus: HTMLElement | null;
  } | null = null;

  /** Whether a context menu is open. */
  get isOpen(): boolean {
    return this.current !== null;
  }

  /** Opens a context menu at viewport coordinates `position`. */
  open(
    position: { readonly x: number; readonly y: number },
    source: ContextMenuSource,
    options: ContextMenuOptions = {},
  ): void {
    this.close();
    const overlay = createOverlayRef(this.injector, {
      positionStrategy: createFlexibleConnectedPositionStrategy(this.injector, position)
        .withPositions([
          { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'top' },
          { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
          { originX: 'start', originY: 'top', overlayX: 'end', overlayY: 'top' },
          { originX: 'start', originY: 'top', overlayX: 'end', overlayY: 'bottom' },
        ])
        .withPush(true),
      scrollStrategy: createCloseScrollStrategy(this.injector),
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
      panelClass: 'mp-context-menu',
    });
    const menu = overlay.attach(new ComponentPortal(ActionMenu, null, this.injector));
    if (typeof source === 'string') menu.setInput('folder', source);
    else menu.setInput('items', source);
    if (options.label) menu.setInput('label', options.label);
    menu.instance.activated.subscribe(() => {
      this.close();
    });
    overlay.backdropClick().subscribe(() => {
      this.close();
    });
    overlay.keydownEvents().subscribe((event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.close();
      }
    });
    this.current = { overlay, restoreFocus: options.restoreFocus ?? null };
    menu.changeDetectorRef.detectChanges();
    menu.instance.focusFirst();
  }

  /** Closes the open context menu, if any. */
  close(): void {
    const current = this.current;
    if (!current) return;
    this.current = null;
    current.overlay.dispose();
    current.restoreFocus?.focus();
  }
}

/**
 * Opens a context menu on right-click, Shift+F10 or the ContextMenu key:
 * `<div [mpContextMenu]="'Loaders/text/x-customer/Actions'">`. A `null` source does nothing.
 */
@Directive({
  selector: '[mpContextMenu]',
  host: {
    '(contextmenu)': 'openAtPointer($event)',
    '(keydown.shift.f10)': 'openAtElement($event)',
    '(keydown.contextmenu)': 'openAtElement($event)',
  },
})
export class ContextMenuTrigger {
  private readonly menus = inject(ContextMenuService);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly mpContextMenu = input.required<ContextMenuSource | null>();
  readonly mpContextMenuLabel = input('');

  protected openAtPointer(event: MouseEvent): void {
    this.openAt(event, { x: event.clientX, y: event.clientY });
  }

  protected openAtElement(event: Event): void {
    const rect = this.element.nativeElement.getBoundingClientRect();
    this.openAt(event, { x: rect.left, y: rect.bottom });
  }

  private openAt(event: Event, position: { x: number; y: number }): void {
    const source = this.mpContextMenu();
    if (!source) return;
    event.preventDefault();
    const target = event.target instanceof HTMLElement ? event.target : this.element.nativeElement;
    this.menus.open(position, source, {
      restoreFocus: target,
      ...(this.mpContextMenuLabel() ? { label: this.mpContextMenuLabel() } : {}),
    });
  }
}
