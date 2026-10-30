import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { VirtualViewport } from './virtual-viewport';

@Component({
  selector: 'mp-test-viewport',
  imports: [VirtualViewport],
  template: `<div
    tabindex="0"
    [mpVirtualViewport]="count()"
    [mpVirtualRowHeight]="20"
    [mpVirtualHeader]="header()"
  ></div>`,
})
class Host {
  readonly count = signal(1000);
  readonly header = signal(0);
  readonly viewport = viewChild.required(VirtualViewport);
}

async function setup(height = 200) {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height);
  const fixture = TestBed.createComponent(Host);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  const element = (fixture.nativeElement as HTMLElement).querySelector('div');
  if (!element) throw new Error('No viewport');
  return { fixture, viewport: fixture.componentInstance.viewport(), element };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.querySelectorAll('mp-test-viewport').forEach((el) => {
    el.remove();
  });
});

describe('VirtualViewport', () => {
  it('renders the visible rows and some overscan, and sizes the spacer for all of them', async () => {
    const { viewport } = await setup();
    // 200 pixels show 10 rows of 20, plus 8 below.
    expect(viewport.range()).toEqual({ start: 0, end: 18 });
    expect(viewport.totalHeight()).toBe(20_000);
    expect(viewport.offset()).toBe(0);
    expect(viewport.pageSize()).toBe(9);
  });

  it('follows the scroll position and never passes the last row', async () => {
    const { fixture, viewport, element } = await setup();
    element.scrollTop = 4000;
    element.dispatchEvent(new Event('scroll'));
    expect(viewport.range()).toEqual({ start: 192, end: 218 });
    expect(viewport.offset()).toBe(3840);
    fixture.componentInstance.count.set(205);
    await fixture.whenStable();
    expect(viewport.range()).toEqual({ start: 192, end: 205 });
    fixture.componentInstance.count.set(0);
    await fixture.whenStable();
    expect(viewport.range()).toEqual({ start: 192, end: 192 });
  });

  it('reveals a row by scrolling just enough, minding a sticky header', async () => {
    const { fixture, viewport, element } = await setup();
    viewport.reveal(50);
    expect(element.scrollTop).toBe(820);
    expect(viewport.range().start).toBe(33);
    viewport.reveal(45);
    expect(element.scrollTop).toBe(820);
    viewport.reveal(2);
    expect(element.scrollTop).toBe(40);
    fixture.componentInstance.header.set(20);
    await fixture.whenStable();
    // Row 11 ends at 240; 180 pixels are visible below the header.
    viewport.reveal(11);
    expect(element.scrollTop).toBe(60);
  });

  it('gives a point below a row for menus, inside the viewport, and focuses', async () => {
    const { viewport, element } = await setup();
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 100, 300, 200));
    expect(viewport.pointFor(0)).toEqual({ x: 30, y: 120 });
    expect(viewport.pointFor(100)).toEqual({ x: 30, y: 300 });
    viewport.focus();
    expect(document.activeElement).toBe(element);
  });

  it('assumes a height before it can measure one', async () => {
    const { viewport } = await setup(0);
    expect(viewport.range()).toEqual({ start: 0, end: 38 });
    expect(viewport.pageSize()).toBe(29);
  });
});
