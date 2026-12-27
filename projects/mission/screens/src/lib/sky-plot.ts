import { Component, computed, input } from '@angular/core';
import { Look, lookAt, orbitOf } from '@mc/orbit';
import { Pass, Satellite } from '@mc/model';
import { clockTime } from './kit/mission-data';
import { DRAWING } from './kit/tones';

const RADIUS = 140;
const CENTRE = 170;
const STEP = 15_000;
const MARK = 120_000;

/** Where a direction of the sky is on the plot: the zenith in the middle, the horizon outside. */
export function onSky(azimuth: number, elevation: number): readonly [number, number] {
  const r = (RADIUS * (90 - elevation)) / 90;
  const a = (azimuth * Math.PI) / 180;
  return [CENTRE + r * Math.sin(a), CENTRE - r * Math.cos(a)];
}

/** The path at every second minute, where there is room for the time. */
function marksOf(
  path: readonly { readonly time: number; readonly look: Look }[],
): { readonly x: number; readonly y: number; readonly text: string }[] {
  const marks: { x: number; y: number; text: string }[] = [];
  for (const { time, look } of path) {
    if (Math.floor(time / MARK) === Math.floor((time - STEP) / MARK)) continue;
    const [x, y] = onSky(look.azimuth, look.elevation);
    const last = marks.at(-1);
    if (last && Math.abs(last.x - x) < 40 && Math.abs(last.y - y) < 14) continue;
    marks.push({ x, y, text: clockTime(time).slice(0, 5) });
  }
  return marks;
}

const at = (point: readonly [number, number]) => `${point[0].toFixed(1)} ${point[1].toFixed(1)}`;

/** The sky above a station with the path of the satellite through it. */
@Component({
  selector: 'mc-sky-plot',
  template: `
    <svg viewBox="0 0 340 340" role="img" [attr.aria-label]="label()">
      @for (ring of rings; track ring.elevation) {
        <circle class="grid" cx="170" cy="170" [attr.r]="ring.radius" />
        <text class="quiet" x="173" [attr.y]="170 - ring.radius + 12">{{ ring.elevation }}°</text>
      }
      @for (ray of rays; track ray.azimuth) {
        <path class="grid" [attr.d]="ray.path" />
        <text class="mid" [class.quiet]="!ray.strong" [attr.x]="ray.x" [attr.y]="ray.y">
          {{ ray.text }}
        </text>
      }
      @if (track(); as t) {
        <path class="line info" [attr.d]="t.past" />
        <path class="line muted dots" [attr.d]="t.next" />
        @for (mark of t.marks; track mark.text) {
          <circle class="muted fill" [attr.cx]="mark.x" [attr.cy]="mark.y" r="2.5" />
          <text class="quiet halo" [attr.x]="mark.x + 6" [attr.y]="mark.y - 4">
            {{ mark.text }}
          </text>
        }
        @if (t.now; as now) {
          <circle
            class="line radio dash"
            [attr.cx]="now[0]"
            [attr.cy]="now[1]"
            [attr.r]="12 + error()"
          />
          <circle class="info body" [attr.cx]="now[0]" [attr.cy]="now[1]" r="7" />
          <circle class="info fill" [attr.cx]="now[0]" [attr.cy]="now[1]" r="3" />
        }
      }
    </svg>
  `,
  styles: `
    ${DRAWING}
    svg {
      max-block-size: 330px;
    }
  `,
})
export class SkyPlot {
  readonly satellite = input.required<Satellite>();
  readonly pass = input.required<Pass | null>();
  readonly time = input.required<number>();
  /** How far the antenna is off, in degrees. */
  readonly error = input(0);

  protected readonly rings = [0, 15, 30, 45, 60, 75].map((elevation) => ({
    elevation,
    radius: (RADIUS * (90 - elevation)) / 90,
  }));
  protected readonly rays = Array.from({ length: 12 }, (_, i) => {
    const azimuth = i * 30;
    const [x, y] = onSky(azimuth, -9.5);
    return {
      azimuth,
      x,
      y: y + 4,
      strong: azimuth % 90 === 0,
      text: azimuth % 90 === 0 ? 'NESW'.charAt(azimuth / 90) : String(azimuth).padStart(3, '0'),
      path: `M${at(onSky(azimuth, 75))}L${at(onSky(azimuth, 0))}`,
    };
  });

  /** The path of the pass; it stays the same while the satellite goes along it. */
  private readonly path = computed(() => {
    const pass = this.pass();
    if (!pass) return null;
    const orbit = orbitOf(this.satellite());
    return orbit
      .statesBetween(pass.start, pass.end, STEP)
      .map((state) => ({ time: state.time, look: lookAt(pass.station, state) }));
  });
  protected readonly track = computed(() => {
    const path = this.path();
    const time = this.time();
    const pass = this.pass();
    if (!path || !pass) return null;
    const line = (points: typeof path) =>
      points
        .map((p, i) => `${i ? 'L' : 'M'}${at(onSky(p.look.azimuth, p.look.elevation))}`)
        .join('');
    const state = orbitOf(this.satellite()).stateAt(time);
    const look =
      state && time >= pass.start && time <= pass.end ? lookAt(pass.station, state) : null;
    return {
      past: line(path.filter((p) => p.time <= time)),
      next: line(path.filter((p) => p.time >= time - STEP)),
      marks: marksOf(path),
      now: look ? onSky(look.azimuth, look.elevation) : null,
    };
  });
  protected readonly label = computed(() => {
    const pass = this.pass();
    return pass
      ? `Path of ${this.satellite().name} over ${pass.station.name}, highest at ${pass.maxElevation.toFixed(0)} degrees`
      : 'No contact is known';
  });
}
