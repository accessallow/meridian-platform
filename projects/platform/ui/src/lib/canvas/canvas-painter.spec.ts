import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CanvasPainter, Painter } from './canvas-painter';

let resized: () => void;
let disconnected = false;
class FakeResizeObserver {
  constructor(callback: () => void) {
    resized = callback;
  }
  observe = () => {
    resized();
  };
  unobserve = () => undefined;
  disconnect = () => {
    disconnected = true;
  };
}

const painted: string[] = [];
const color = signal('red');

@Component({ imports: [CanvasPainter], template: `<canvas [mpPainter]="painter"></canvas>` })
class Host {
  readonly painter: Painter = (_, width, height, canvas) => {
    painted.push(
      `${color()} ${String(width)}x${String(height)} on ${String(canvas.width)}x${String(canvas.height)}`,
    );
  };
}

describe('CanvasPainter', () => {
  const setTransform = vi.fn();
  const clearRect = vi.fn();
  let [width, height] = [100, 50];

  beforeEach(() => {
    painted.length = 0;
    [width, height] = [100, 50];
    disconnected = false;
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.stubGlobal('devicePixelRatio', 2);
    vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
    vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockImplementation(() => height);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      setTransform,
      clearRect,
    } as unknown as null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('paints in CSS pixels on a canvas as fine as the screen', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    expect(painted).toEqual(['red 100x50 on 200x100']);
    expect(setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
  });

  it('covers the last column of pixels on a screen with a fractional scale', async () => {
    vi.stubGlobal('devicePixelRatio', 1.5);
    width = 101;
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    expect(painted.at(-1)).toContain('101x50 on 152x75');
    expect(setTransform).toHaveBeenLastCalledWith(152 / 101, 0, 0, 1.5, 0, 0);
    expect(clearRect).toHaveBeenLastCalledWith(0, 0, 101, 50);
  });

  it('paints again when its size or a signal the painter read changes', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    color.set('blue');
    await fixture.whenStable();
    width = 80;
    resized();
    await fixture.whenStable();
    expect(painted.slice(1)).toEqual(['blue 100x50 on 200x100', 'blue 80x50 on 160x100']);
  });

  it('paints nothing without a size, and stops watching when destroyed', async () => {
    width = 0;
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    expect(painted).toEqual([]);
    fixture.destroy();
    expect(disconnected).toBe(true);
  });
});
