import { Component, computed, inject } from '@angular/core';
import { formatDegrees, Satellite } from '@mc/model';
import {
  circleAround,
  coverageAngle,
  GeoPoint,
  orbitOf,
  OrbitState,
  subsolarPoint,
} from '@mc/orbit';
import { CanvasPainter, Painter } from './canvas-painter';
import { paintBaseMap, paintNight, paintPath } from './map-painter';
import { MissionScene } from './mission-scene';
import { MapPalette, paletteOf } from './palette';
import { SatellitePicker } from './satellite-picker';

const MINUTE = 60_000;
/** The elevation above which a satellite counts as visible in its coverage circle. */
const COVERAGE_ELEVATION = 5;

interface Marker {
  readonly satellite: Satellite;
  readonly left: string;
  readonly top: string;
  /** Near the right edge the name goes to the left of the mark. */
  readonly flip: boolean;
  readonly label: string;
}

const percent = (value: number) => `${value.toFixed(2)}%`;
const place = ({ latitude, longitude }: GeoPoint) => ({
  left: percent(((longitude + 180) / 360) * 100),
  top: percent(((90 - latitude) / 180) * 100),
  flip: longitude > 135,
});

/**
 * The Ground Track: a flat map with the point below each satellite, and for the one in focus its
 * path over the last and the next revolution and the area that can see it. It needs no WebGL.
 */
@Component({
  selector: 'mc-ground-track',
  imports: [CanvasPainter, SatellitePicker],
  providers: [MissionScene],
  template: `
    <div class="bar">
      <mc-satellite-picker />
      <span class="figures">{{ figures() }}</span>
    </div>
    <div class="area">
      <div class="map">
        <canvas [mcPainter]="painter()" role="img" [attr.aria-label]="summary()"></canvas>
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
    this.states().map(({ satellite, state }) => ({
      satellite,
      ...place(state),
      label: satellite.name,
    })),
  );

  protected readonly stations = computed(() =>
    this.scene.stations().map((s) => ({ id: s.id, name: s.name, ...place(s) })),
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
    return (context, width, height, canvas) => {
      if (!showing) return;
      const palette = paletteOf(canvas);
      context.drawImage(this.baseMap(canvas, palette), 0, 0, width, height);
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

  /** The sea and the land, painted once for each size and theme. */
  private baseMap(canvas: HTMLCanvasElement, palette: MapPalette): HTMLCanvasElement {
    const { width, height } = canvas;
    const key = `${String(width)}x${String(height)} ${JSON.stringify(palette)}`;
    if (this.base?.key !== key) {
      const image = canvas.ownerDocument.createElement('canvas');
      image.width = width;
      image.height = height;
      const context = image.getContext('2d');
      if (context) paintBaseMap(context, width, height, palette);
      this.base = { key, image };
    }
    return this.base.image;
  }
}
