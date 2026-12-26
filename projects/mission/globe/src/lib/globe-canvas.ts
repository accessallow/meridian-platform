import {
  afterNextRender,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { GlobeScene } from './globe-scene';
import { GlobeRequests, MissionScene } from './mission-scene';
import { paletteOf } from './palette';

const TURN_STEP = Math.PI / 24;
const ZOOM_STEP = 0.85;
/** A pointer that moved further than this, in pixels, was dragging the globe. */
const CLICK_TOLERANCE = 4;

/**
 * Runs the {@link GlobeScene} on a canvas: it follows the fleet, the focus, the theme and the
 * size, draws only while somebody can see it, and handles the mouse and the keyboard.
 */
@Directive({
  selector: 'canvas[mcGlobe]',
  exportAs: 'mcGlobe',
  host: {
    '(pointerdown)': 'press($event)',
    '(click)': 'pick($event)',
    '(keydown)': 'key($event)',
  },
})
export class GlobeCanvas {
  /** WebGL is not available, so there is no globe. */
  readonly unavailable = output();
  private readonly canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
  private readonly mission = inject(MissionScene);
  private readonly requests = inject(GlobeRequests);
  private readonly scene = signal<GlobeScene | null>(null);
  private pressed = { x: 0, y: 0 };

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      let scene: GlobeScene;
      try {
        scene = new GlobeScene(this.canvas);
      } catch {
        this.unavailable.emit();
        return;
      }
      const observer = new ResizeObserver(() => {
        scene.resize(this.canvas.clientWidth, this.canvas.clientHeight);
      });
      observer.observe(this.canvas);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        scene.dispose();
      });
      this.scene.set(scene);
    });

    effect(() => {
      // The time is read too, so that a change of theme shows within a second.
      this.mission.clock()?.time();
      const content = {
        satellites: this.mission.satellites(),
        stations: this.mission.stations(),
        focused: this.mission.focused(),
      };
      this.scene()?.update(content, paletteOf(this.canvas));
    });

    effect((onCleanup) => {
      const [scene, clock] = [this.scene(), this.mission.clock()];
      if (!scene || !clock || !this.mission.showing()) return;
      let frame = 0;
      const draw = () => {
        scene.render(clock.now());
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
      onCleanup(() => {
        cancelAnimationFrame(frame);
      });
    });

    effect(() => {
      const [scene, clock] = [this.scene(), this.mission.clock()];
      if (!this.mission.focused() || !scene || !clock) return;
      const now = clock.now();
      if (!scene.focusInView(now)) scene.centreFocus(now, this.animate());
    });

    let handled = 0;
    effect(() => {
      const [scene, clock] = [this.scene(), this.mission.clock()];
      const request = this.requests.centre();
      if (!scene || !clock || request === handled) return;
      handled = request;
      scene.centreFocus(clock.now(), this.animate());
    });
  }

  zoomIn(): void {
    this.scene()?.zoom(ZOOM_STEP);
  }

  zoomOut(): void {
    this.scene()?.zoom(1 / ZOOM_STEP);
  }

  protected press(event: PointerEvent): void {
    this.pressed = { x: event.clientX, y: event.clientY };
  }

  protected pick(event: MouseEvent): void {
    const moved = Math.hypot(event.clientX - this.pressed.x, event.clientY - this.pressed.y);
    if (moved > CLICK_TOLERANCE) return;
    const satellite = this.scene()?.satelliteAt(event.offsetX, event.offsetY);
    if (satellite) this.mission.select(satellite);
  }

  protected key(event: KeyboardEvent): void {
    const scene = this.scene();
    if (!scene || event.ctrlKey || event.altKey || event.metaKey) return;
    const commands: Partial<Record<string, () => void>> = {
      ArrowLeft: () => {
        scene.rotate(-TURN_STEP, 0);
      },
      ArrowRight: () => {
        scene.rotate(TURN_STEP, 0);
      },
      ArrowUp: () => {
        scene.rotate(0, TURN_STEP);
      },
      ArrowDown: () => {
        scene.rotate(0, -TURN_STEP);
      },
      '+': () => {
        scene.zoom(ZOOM_STEP);
      },
      '=': () => {
        scene.zoom(ZOOM_STEP);
      },
      '-': () => {
        scene.zoom(1 / ZOOM_STEP);
      },
    };
    const command = commands[event.key];
    if (!command) return;
    event.preventDefault();
    command();
  }

  private animate(): boolean {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
