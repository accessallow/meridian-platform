import {
  afterNextRender,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';

/** Paints an empty canvas of `width` × `height` CSS pixels. Reads signals to repaint when they change. */
export type Painter = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  canvas: HTMLCanvasElement,
) => void;

/**
 * Keeps a canvas as sharp as the screen, and repaints it when its size changes or a signal that
 * the painter read changes. A canvas says nothing to assistive technology: give it a role and a
 * label, and offer the same facts as text elsewhere.
 *
 * @example
 * <canvas [mpPainter]="painter()" role="img" [attr.aria-label]="summary()"></canvas>
 */
@Directive({ selector: 'canvas[mpPainter]' })
export class CanvasPainter {
  readonly painter = input.required<Painter>({ alias: 'mpPainter' });
  private readonly canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
  private readonly size = signal({ width: 0, height: 0 });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new ResizeObserver(() => {
        this.size.set({ width: this.canvas.clientWidth, height: this.canvas.clientHeight });
      });
      observer.observe(this.canvas);
      destroyRef.onDestroy(() => {
        observer.disconnect();
      });
    });
    effect(() => {
      const { width, height } = this.size();
      const paint = this.painter();
      const context = width > 0 && height > 0 ? this.canvas.getContext('2d') : null;
      if (!context) return;
      const scale = window.devicePixelRatio || 1;
      const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      // The rounded size, not `scale`: the painter must reach the last row and column of pixels.
      context.setTransform(w / width, 0, 0, h / height, 0, 0);
      context.clearRect(0, 0, width, height);
      paint(context, width, height, this.canvas);
    });
  }
}
