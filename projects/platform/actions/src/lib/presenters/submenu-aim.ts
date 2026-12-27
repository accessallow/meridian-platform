import { CdkMenu, MENU_AIM } from '@angular/cdk/menu';
import { DestroyRef, Directive, inject } from '@angular/core';

/** A position of the pointer. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** How long the pointer may rest on another item before the open submenu gives way to it. */
export const REST_DELAY = 250;

/** How many positions the direction is measured over: one step alone is too coarse. */
const TRAIL = 4;

/** Room above and below the submenu that still counts as heading for it. */
const MARGIN = 12;

/**
 * Whether a pointer that went from one point to another heads for a submenu beside it: it comes
 * closer, between the lines to the top and the bottom of the submenu's near edge.
 */
export function headsFor(from: Point, to: Point, submenu: DOMRectReadOnly): boolean {
  const right = submenu.left + submenu.right > 2 * from.x;
  const edge = right ? submenu.left : submenu.right;
  const distance = Math.abs(edge - from.x);
  const travelled = right ? to.x - from.x : from.x - to.x;
  if (travelled <= 0) return false;
  const y = from.y + ((to.y - from.y) * distance) / travelled;
  return y >= submenu.top - MARGIN && y <= submenu.bottom + MARGIN;
}

/**
 * Keeps a submenu open while the pointer is on its way to it across other items of the menu, as
 * desktop menus do. The CDK has a menu aim too, but it loses the open submenu when an item has
 * elements in it (an icon, a shortcut), and it closes the submenu when the way takes longer than
 * its fixed delay.
 */
@Directive({
  selector: '[mpSubmenuAim]',
  providers: [{ provide: MENU_AIM, useExisting: SubmenuAim }],
  host: {
    '(mouseover)': 'follow($event)',
    '(mousemove)': 'follow($event)',
    '(mouseleave)': 'forget()',
  },
})
export class SubmenuAim {
  private menu: CdkMenu | null = null;
  private trail: Point[] = [];
  private waiting: (() => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.forget();
    });
  }

  /** Called by the CDK with the menu this is on. */
  initialize(menu: CdkMenu): void {
    this.menu = menu;
  }

  /** Called by the CDK when the pointer enters an item: `change` closes the open submenu. */
  toggle(change: () => void): void {
    this.stopWaiting();
    if (this.isAiming()) this.wait(change);
    else change();
  }

  /** `mouseover` comes before the `mouseenter` that the CDK acts on, and `mousemove` after it. */
  protected follow(event: MouseEvent): void {
    this.trail = [...this.trail, { x: event.clientX, y: event.clientY }].slice(-TRAIL);
    const change = this.waiting;
    if (!change || event.type !== 'mousemove') return;
    this.toggle(change);
  }

  /** The pointer left the menu, for the submenu or for somewhere else. */
  protected forget(): void {
    this.stopWaiting();
    this.trail = [];
  }

  private isAiming(): boolean {
    const from = this.trail[0];
    const to = this.trail.at(-1);
    const submenu = this.menu?.items.find((item) => item.isMenuOpen())?.getMenu();
    if (!from || !to || !submenu) return false;
    return headsFor(from, to, submenu.nativeElement.getBoundingClientRect());
  }

  private wait(change: () => void): void {
    this.waiting = change;
    this.timer = setTimeout(() => {
      this.stopWaiting();
      change();
    }, REST_DELAY);
  }

  private stopWaiting(): void {
    clearTimeout(this.timer);
    this.waiting = null;
  }
}
