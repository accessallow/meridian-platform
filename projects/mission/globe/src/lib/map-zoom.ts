import { Directive, ElementRef, inject, model } from '@angular/core';
import { MapWindow, moveBy, WHOLE_MAP, zoomAt } from './map-window';

const ZOOM_STEP = 1.4;
const MOVE_STEP = 0.15;
/** A pointer that moved less than this, in pixels, is a click. */
const CLICK_TOLERANCE = 4;
/** `deltaY` in pixels, for each `deltaMode`: pixels, lines and pages. */
const WHEEL_UNITS = [1, 16, 400];

/** Zooms and moves the {@link MapWindow} of a map with the wheel, by dragging and with the keyboard. */
@Directive({
  selector: '[mcMapZoom]',
  exportAs: 'mcMapZoom',
  host: {
    '(wheel)': 'wheel($event)',
    '(keydown)': 'key($event)',
    '(pointerdown)': 'press($event)',
    '(pointermove)': 'drag($event)',
    '(pointerup)': 'release()',
    '(pointercancel)': 'release()',
  },
})
export class MapZoom {
  readonly window = model.required<MapWindow>({ alias: 'mcMapZoom' });
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private last: { readonly x: number; readonly y: number } | null = null;
  private dragging = false;

  zoomIn(): void {
    this.window.update((w) => zoomAt(w, ZOOM_STEP));
  }

  zoomOut(): void {
    this.window.update((w) => zoomAt(w, 1 / ZOOM_STEP));
  }

  reset(): void {
    this.window.set(WHOLE_MAP);
  }

  /** With Ctrl or without, as on the globe. The browser must not zoom the page as well. */
  protected wheel(event: WheelEvent): void {
    event.preventDefault();
    const { left, top, width, height } = this.element.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    const pixels = event.deltaY * (WHEEL_UNITS[event.deltaMode] ?? 1);
    // Pinching on a touchpad arrives as Ctrl and very small steps.
    const strength = event.ctrlKey && Math.abs(pixels) < 50 ? 0.01 : 0.002;
    const [x, y] = [(event.clientX - left) / width, (event.clientY - top) / height];
    this.window.update((w) => zoomAt(w, Math.exp(-pixels * strength), x, y));
  }

  protected key(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const move = (left: number, top: number) => () => {
      this.window.update((w) => moveBy(w, left * MOVE_STEP, top * MOVE_STEP));
    };
    const zoomIn = () => {
      this.zoomIn();
    };
    const commands: Partial<Record<string, () => void>> = {
      ArrowLeft: move(-1, 0),
      ArrowRight: move(1, 0),
      ArrowUp: move(0, -1),
      ArrowDown: move(0, 1),
      '+': zoomIn,
      '=': zoomIn,
      '-': () => {
        this.zoomOut();
      },
      '0': () => {
        this.reset();
      },
    };
    const command = commands[event.key];
    if (!command) return;
    event.preventDefault();
    command();
  }

  protected press(event: PointerEvent): void {
    if (event.button === 0) this.last = { x: event.clientX, y: event.clientY };
  }

  protected drag(event: PointerEvent): void {
    const { last } = this;
    if (!last) return;
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
    if (!this.dragging) {
      if (Math.hypot(dx, dy) < CLICK_TOLERANCE) return;
      // Only now, because the satellites on the map would not get their clicks otherwise.
      this.dragging = true;
      this.element.setPointerCapture(event.pointerId);
    }
    this.last = { x: event.clientX, y: event.clientY };
    const { clientWidth, clientHeight } = this.element;
    this.window.update((w) => moveBy(w, -dx / clientWidth, -dy / clientHeight));
  }

  protected release(): void {
    this.last = null;
    this.dragging = false;
  }
}
