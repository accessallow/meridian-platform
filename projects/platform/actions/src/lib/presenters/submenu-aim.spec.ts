import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { coreModule } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { actionsModule } from '../actions-module';
import { provideMeridianActions } from '../provide-actions';
import { ActionMenu } from './action-menu';
import { MenuItem } from './menu-model';
import { headsFor, REST_DELAY } from './submenu-aim';

const SUBMENU = new DOMRect(200, 0, 150, 200);

describe('headsFor', () => {
  it('is true on the way to any part of the near edge', () => {
    expect(headsFor({ x: 50, y: 10 }, { x: 60, y: 10 }, SUBMENU)).toBe(true);
    expect(headsFor({ x: 50, y: 10 }, { x: 60, y: 20 }, SUBMENU)).toBe(true);
  });

  it('is false past its ends, straight down, standing still and away from it', () => {
    expect(headsFor({ x: 50, y: 10 }, { x: 60, y: 40 }, SUBMENU)).toBe(false);
    expect(headsFor({ x: 50, y: 10 }, { x: 50, y: 40 }, SUBMENU)).toBe(false);
    expect(headsFor({ x: 50, y: 10 }, { x: 50, y: 10 }, SUBMENU)).toBe(false);
    expect(headsFor({ x: 50, y: 10 }, { x: 40, y: 10 }, SUBMENU)).toBe(false);
  });

  it('works for a submenu on the left', () => {
    expect(headsFor({ x: 500, y: 10 }, { x: 490, y: 14 }, SUBMENU)).toBe(true);
    expect(headsFor({ x: 500, y: 10 }, { x: 510, y: 14 }, SUBMENU)).toBe(false);
  });
});

const child = (id: string): MenuItem => ({
  kind: 'command',
  id,
  label: `${id} child`,
  run: () => undefined,
});
const parent = (id: string, items = [child(id)]): MenuItem => ({
  kind: 'submenu',
  id,
  label: signal(id),
  icon: null,
  folder: null,
  items: signal(items),
});

@Component({
  imports: [ActionMenu],
  template: `<mp-action-menu [items]="items" label="Test" />`,
})
class Host {
  // In an overlay, like every menu of the application: the CDK treats an inline one differently.
  readonly items = [
    parent('Menu', [
      parent('First'),
      { kind: 'command', id: 'plain', label: 'Plain', run: () => undefined },
      parent('Second'),
    ]),
  ];
}

describe('SubmenuAim', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** A menu with its first submenu open, and the pointer on that submenu's item. */
  async function setup() {
    await createTestPlatform({
      modules: [coreModule, uiModule, actionsModule],
      providers: [provideMeridianActions({ isMac: false })],
    });
    const fixture = TestBed.createComponent(Host);
    document.body.append(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(SUBMENU);
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLElement>('.mp-menu-item')?.click();
    await fixture.whenStable();
    const menu = document.querySelector('.mp-menu[aria-label="Menu"]');
    const items = [...(menu?.querySelectorAll<HTMLElement>('.mp-menu-item') ?? [])];
    const fire = (target: Element, type: string, x: number, y: number) =>
      target.dispatchEvent(
        new MouseEvent(type, { clientX: x, clientY: y, bubbles: type !== 'mouseenter' }),
      );
    const enter = (index: number, x: number, y: number) => {
      const item = items[index];
      if (!item) throw new Error(`No item ${String(index)}`);
      fire(item, 'mouseover', x, y);
      fire(item, 'mouseenter', x, y);
      fire(item, 'mousemove', x, y);
    };
    const move = (index: number, x: number, y: number) => {
      const item = items[index];
      if (item) fire(item, 'mousemove', x, y);
    };
    const leave = () => {
      menu?.dispatchEvent(new MouseEvent('mouseleave'));
    };
    const open = () => {
      TestBed.tick();
      return ['First', 'Second'].filter((name) =>
        document.querySelector(`.mp-menu[aria-label="${name}"]`),
      );
    };
    items[0]?.focus();
    items[0]?.click();
    expect(open()).toEqual(['First']);
    vi.useFakeTimers();
    enter(0, 50, 10);
    return { enter, move, leave, open };
  }

  it('keeps the submenu open for as long as the pointer heads for it', async () => {
    const { enter, move, leave, open } = await setup();
    enter(1, 60, 20);
    for (let x = 70; x < 200; x += 10) {
      vi.advanceTimersByTime(REST_DELAY - 50);
      move(1, x, 20 + (x - 60) / 2);
      expect(open()).toEqual(['First']);
    }
    leave();
    vi.advanceTimersByTime(REST_DELAY * 2);
    expect(open()).toEqual(['First']);
  });

  it('closes it when the pointer rests on another item', async () => {
    const { enter, open } = await setup();
    enter(1, 60, 20);
    expect(open()).toEqual(['First']);
    vi.advanceTimersByTime(REST_DELAY);
    expect(open()).toEqual([]);
  });

  it('closes it at once when the pointer goes straight down or turns away', async () => {
    const { enter, move, open } = await setup();
    enter(1, 60, 20);
    move(1, 45, 24);
    expect(open()).toEqual([]);
  });

  it('opens the submenu of the item the pointer rests on, not of one it crossed', async () => {
    const { enter, open } = await setup();
    enter(1, 60, 20);
    enter(2, 70, 30);
    expect(open()).toEqual(['First']);
    vi.advanceTimersByTime(REST_DELAY);
    expect(open()).toEqual(['Second']);
  });
});
