import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { CanvasPainter, IconButton, Painter } from '@meridian/ui';
import { formatDegrees, Satellite } from '@mc/model';
import {
  circleAround,
  coverageAngle,
  GeoPoint,
  orbitOf,
  OrbitState,
  subsolarPoint,
} from '@mc/orbit';
import { COVERAGE_ELEVATION } from './globe-marks';
import { paintBaseMap, paintNight, paintPath } from './map-painter';
import { bringIn, inWindow, MapWindow, WHOLE_MAP } from './map-window';
import { MapZoom } from './map-zoom';
import { MissionScene } from './mission-scene';
import { MapPalette, paletteOf } from './palette';
import { SatellitePicker } from './satellite-picker';

const MINUTE = 60_000;

interface Marker {
  readonly satellite: Satellite;
  readonly left: string;
  readonly top: string;
  /** Near the right edge the name goes to the left of the mark. */
  readonly flip: boolean;
  readonly label: string;
}

const percent = (value: number) => `${value.toFixed(2)}%`;
const onMap = ({ latitude, longitude }: GeoPoint) =>
  [(longitude + 180) / 360, (90 - latitude) / 180] as const;

/** Where a place is in the window, or `null` outside it. */
function place(window: MapWindow, point: GeoPoint) {
  const { left, top } = inWindow(window, ...onMap(point));
  if (left < 0 || left > 1 || top < 0 || top > 1) return null;
  return { left: percent(left * 100), top: percent(top * 100), flip: left > 0.875 };
}

/**
 * The Ground Track: a flat map with the point below each satellite, and for the one in focus its
 * path over the last and the next revolution and the area that can see it. It needs no WebGL. The
 * wheel, + and - zoom; dragging and the arrow keys move the map.
 */
@Component({
  selector: 'mc-ground-track',
  imports: [CanvasPainter, IconButton, MapZoom, SatellitePicker],
  providers: [MissionScene],
  template: `
    <div class="bar">
      <mc-satellite-picker />
      <span class="tools">
        <button
          mpIconButton
          type="button"
          icon="mc-zoom-in"
          label="Zoom in"
          (click)="map.zoomIn()"
        ></button>
        <button
          mpIconButton
          type="button"
          icon="mc-zoom-out"
          label="Zoom out"
          (click)="map.zoomOut()"
        ></button>
        <button
          mpIconButton
          type="button"
          icon="mc-map"
          label="Show the whole map"
          (click)="map.reset()"
        ></button>
      </span>
      <span class="figures">{{ figures() }}</span>
    </div>
    <div class="area">
      <div
        class="map"
        [(mcMapZoom)]="window"
        #map="mcMapZoom"
        [class.zoomed]="window().zoom > 1"
        tabindex="0"
        role="group"
        aria-label="Map. Plus and minus zoom, arrow keys move it, 0 shows all of it."
      >
        <canvas [mpPainter]="painter()" role="img" [attr.aria-label]="summary()"></canvas>
        @for (station of stations(); track station.id) {
          <span
            class="station"
            [class.flip]="station.flip"
            [style.left]="station.left"
            [style.top]="station.top"
          >
            <span class="name">{{ station.name }}</span>
          </span>
        }
        @for (marker of markers(); track marker.satellite.id) {
          <button
            type="button"
            class="satellite"
            [class.flip]="marker.flip"
            [class.focused]="marker.satellite === scene.focused()"
            [attr.aria-pressed]="marker.satellite === scene.focused()"
            [attr.aria-label]="marker.label"
            [style.left]="marker.left"
            [style.top]="marker.top"
            (click)="scene.select(marker.satellite)"
          >
            <span class="name">{{ marker.satellite.name }}</span>
          </button>
        }
      </div>
    </div>
  `,
  styleUrl: './ground-track.css',
})
export class GroundTrack {
  protected readonly scene = inject(MissionScene);
  protected readonly window = signal(WHOLE_MAP);
  private base: { readonly key: string; readonly image: HTMLCanvasElement } | null = null;

  /** Mission time in whole seconds; nothing here needs to move faster. */
  private readonly second = computed(
    () => Math.floor((this.scene.clock()?.time() ?? 0) / 1000) * 1000,
  );

  private readonly states = computed(() =>
    this.scene.satellites().flatMap((satellite) => {
      const state = orbitOf(satellite).stateAt(this.second());
      return state ? [{ satellite, state }] : [];
    }),
  );

  protected readonly markers = computed<readonly Marker[]>(() =>
    this.states().flatMap(({ satellite, state }) => {
      const at = place(this.window(), state);
      return at ? [{ satellite, ...at, label: satellite.name }] : [];
    }),
  );

  protected readonly stations = computed(() =>
    this.scene.stations().flatMap((s) => {
      const at = place(this.window(), s);
      return at ? [{ id: s.id, name: s.name, ...at }] : [];
    }),
  );

  private readonly focusedState = computed<OrbitState | null>(() => {
    const focused = this.scene.focused();
    return this.states().find((s) => s.satellite === focused)?.state ?? null;
  });

  protected readonly figures = computed(() => {
    const state = this.focusedState();
    if (!state) return '';
    return [
      formatDegrees(state.latitude, 'latitude'),
      formatDegrees(state.longitude, 'longitude'),
      `${state.altitude.toFixed(0)} km`,
      state.sunlit ? 'Sunlight' : 'Eclipse',
    ].join(' · ');
  });

  protected readonly summary = computed(() => {
    const focused = this.scene.focused();
    return focused
      ? `World map with the ground track of ${focused.name}`
      : 'World map with the satellites of the fleet';
  });

  /** The path one revolution back and one ahead, computed again once a minute. */
  private readonly track = computed(() => {
    const focused = this.scene.focused();
    if (!focused) return null;
    const orbit = orbitOf(focused);
    const now = this.minute();
    const span = orbit.period * MINUTE;
    return {
      past: orbit.statesBetween(now - span, now, MINUTE),
      next: orbit.statesBetween(now, now + span, MINUTE),
    };
  });
  private readonly minute = computed(() => Math.floor(this.second() / MINUTE) * MINUTE);

  protected readonly painter = computed<Painter>(() => {
    const [showing, second] = [this.scene.showing(), this.second()];
    const [track, state] = [this.track(), this.focusedState()];
    const window = this.window();
    return (context, viewWidth, viewHeight, canvas) => {
      if (!showing) return;
      const palette = paletteOf(canvas);
      context.drawImage(this.baseMap(canvas, palette, window), 0, 0, viewWidth, viewHeight);
      const [width, height] = [viewWidth * window.zoom, viewHeight * window.zoom];
      context.translate(-window.x * width, -window.y * height);
      paintNight(context, width, height, palette, subsolarPoint(second));
      if (track) {
        const style = { color: palette.focus, width: 1.5 };
        paintPath(context, width, height, track.past, { ...style, dash: [2, 4] });
        paintPath(context, width, height, track.next, style);
      }
      if (state) {
        const angle = coverageAngle(state.altitude, COVERAGE_ELEVATION);
        const ring = circleAround(state, angle);
        paintPath(context, width, height, ring, { color: palette.focus, width: 1, dash: [4, 3] });
      }
    };
  });

  constructor() {
    // A satellite that was just chosen is shown, wherever the map is.
    effect(() => {
      if (!this.scene.focused()) return;
      untracked(() => {
        const state = this.focusedState();
        if (state) this.window.update((w) => bringIn(w, ...onMap(state)));
      });
    });
  }

  /** The sea and the land, painted once for each size, theme and window. */
  private baseMap(
    canvas: HTMLCanvasElement,
    palette: MapPalette,
    window: MapWindow,
  ): HTMLCanvasElement {
    const { width, height } = canvas;
    const key = `${String(width)}x${String(height)} ${JSON.stringify([palette, window])}`;
    if (this.base?.key !== key) {
      const image = canvas.ownerDocument.createElement('canvas');
      image.width = width;
      image.height = height;
      const context = image.getContext('2d');
      if (context) {
        const [w, h] = [width * window.zoom, height * window.zoom];
        context.translate(-window.x * w, -window.y * h);
        paintBaseMap(context, w, h, palette, window.zoom > 3 ? 10 : 30);
      }
      this.base = { key, image };
    }
    return this.base.image;
  }
}
