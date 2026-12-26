import { Condition, GroundStation, Satellite } from '@mc/model';
import { coverageAngle, circleAround, OrbitState } from '@mc/orbit';
import { directionOf, ScreenPoint } from './globe-math';
import { Box, LabelRequest, placeLabels } from './label-layout';
import { SatelliteStatus } from './mission-scene';
import { MapPalette } from './palette';

/** The elevation above which a satellite counts as visible in its coverage circle. */
export const COVERAGE_ELEVATION = 5;
const TURN = 2 * Math.PI;
/** How long a dot takes from a satellite to its station, in milliseconds. */
const DOT_MS = 2800;
const DOTS = 3;
/** Room at the bottom for the legend. */
const LEGEND = 30;

/** Where things are on the screen, for one picture. */
export interface MarksFrame {
  readonly width: number;
  readonly height: number;
  readonly palette: MapPalette;
  readonly font: string;
  readonly satellites: readonly { readonly satellite: Satellite; readonly at: ScreenPoint }[];
  readonly stations: readonly { readonly station: GroundStation; readonly at: ScreenPoint }[];
  readonly status: readonly SatelliteStatus[];
  readonly focused: Satellite | null;
  readonly focusState: OrbitState | null;
  /** Where a direction from the Earth's centre is on the screen. */
  readonly project: (point: { x: number; y: number; z: number }) => ScreenPoint;
  /** Real time in milliseconds, which moves the dots, or 0 to keep them still. */
  readonly now: number;
}

interface Name extends LabelRequest {
  readonly name: string;
  readonly note: string;
  readonly noteColor: string;
  readonly station: boolean;
  readonly focused: boolean;
}

type Context = CanvasRenderingContext2D;

/**
 * Draws what lies over the globe: satellites, stations, contacts and names. It is flat and keeps
 * its size at any zoom, so it has a canvas of its own above the one with the Earth.
 */
export class GlobeMarks {
  private readonly context: Context | null;
  /** On which side of its mark each name is. */
  private readonly sides = new Map<string, number>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.context = canvas.getContext('2d');
  }

  paint(frame: MarksFrame): void {
    const { context, canvas } = this;
    if (!context) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const [width, height] = [Math.round(frame.width * scale), Math.round(frame.height * scale)];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, frame.width, frame.height);
    context.lineCap = context.lineJoin = 'round';

    const seen = frame.satellites.filter(({ at }) => !at.hidden);
    const stations = frame.stations.filter(({ at }) => !at.hidden);
    const statusOf = (satellite: Satellite) => frame.status.find((s) => s.satellite === satellite);
    this.coverage(context, frame);
    const taken: Box[] = [];
    const contacts = new Set<GroundStation>();
    for (const { satellite, at } of seen) {
      const place = stations.find((s) => s.station === statusOf(satellite)?.station);
      if (!place) continue;
      contacts.add(place.station);
      taken.push(...link(context, at, place.at, frame));
    }

    const names: Name[] = [];
    for (const { station, at } of stations) {
      const contact = contacts.has(station);
      drawStation(context, at, contact ? frame.palette.contact : frame.palette.station, frame);
      taken.push(around(at, 8));
      names.push(
        this.name(context, frame, at, {
          key: `station ${station.id}`,
          name: station.name,
          note: contact ? 'In contact' : '',
          noteColor: frame.palette.contact,
          station: true,
          focused: false,
          gap: 11,
        }),
      );
    }
    // The satellite in focus is drawn last, over the others, and named first.
    const inFocus = ({ satellite }: { satellite: Satellite }) => satellite === frame.focused;
    for (const { satellite, at } of [...seen].sort((a, b) => +inFocus(a) - +inFocus(b))) {
      const focused = satellite === frame.focused;
      const { condition = 'nominal', note = '' } = statusOf(satellite) ?? {};
      const radius = focused ? 18 : 12;
      drawSatellite(context, at, radius, focused, frame.palette);
      const color = condition === 'alarm' ? frame.palette.alarm : frame.palette.warning;
      if (condition !== 'nominal') {
        drawBadge(context, at.x + radius * 0.76, at.y - radius * 0.76, condition, color, frame);
      }
      taken.push(around(at, radius + 3));
      names.unshift(
        this.name(context, frame, at, {
          key: satellite.id,
          name: satellite.name,
          note,
          noteColor: color,
          station: false,
          focused,
          gap: radius + (focused ? 10 : 5),
        }),
      );
    }
    const area = { left: 4, top: 4, right: frame.width - 4, bottom: frame.height - LEGEND };
    const placed = placeLabels(names, taken, area, this.sides);
    for (const name of names) {
      const box = placed.get(name.key);
      if (box) drawName(context, box, name, frame);
    }
  }

  /** The edge of the area that can see the satellite in focus. */
  private coverage(context: Context, frame: MarksFrame): void {
    const state = frame.focusState;
    if (!state) return;
    const ring = circleAround(state, coverageAngle(state.altitude, COVERAGE_ELEVATION));
    context.beginPath();
    let drawing = false;
    for (const point of ring) {
      const at = frame.project(directionOf(point, 1.002));
      if (at.hidden) drawing = false;
      else if (drawing) context.lineTo(at.x, at.y);
      else {
        context.moveTo(at.x, at.y);
        drawing = true;
      }
    }
    context.strokeStyle = frame.palette.focus;
    context.lineWidth = 1.4;
    context.setLineDash([6, 5]);
    context.stroke();
    context.setLineDash([]);
  }

  private name(
    context: Context,
    frame: MarksFrame,
    at: ScreenPoint,
    name: Omit<Name, 'x' | 'y' | 'width' | 'height'>,
  ): Name {
    const fonts = fontsOf(name, frame.font);
    context.font = fonts.name;
    let width = context.measureText(name.name).width;
    context.font = fonts.note;
    if (name.note) width = Math.max(width, context.measureText(name.note).width);
    const padding = paddingOf(name);
    const height = (name.note ? 32 : 17) + (name.focused ? 8 : 0);
    return { ...name, x: at.x, y: at.y, width: Math.ceil(width) + 2 * padding, height };
  }
}

const paddingOf = (name: { focused: boolean }) => (name.focused ? 9 : 3);
const fontsOf = (name: { focused: boolean }, family: string) => ({
  name: `600 ${name.focused ? '14' : '12'}px ${family}`,
  note: `${name.focused ? '600 ' : ''}12px ${family}`,
});
const around = ({ x, y }: ScreenPoint, radius: number): Box => ({
  left: x - radius,
  top: y - radius,
  right: x + radius,
  bottom: y + radius,
});

function circle(context: Context, x: number, y: number, radius: number): void {
  context.beginPath();
  context.arc(x, y, radius, 0, TURN);
}

/** The line of a contact, with dots on their way down. Returns the boxes it takes. */
function link(context: Context, from: ScreenPoint, to: ScreenPoint, frame: MarksFrame): Box[] {
  const along = (share: number) => ({
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
    hidden: false,
  });
  context.strokeStyle = context.fillStyle = frame.palette.contact;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();
  for (let i = 0; i < DOTS; i++) {
    const at = along(((i + 0.5) / DOTS + frame.now / DOT_MS) % 1);
    circle(context, at.x, at.y, 3.2);
    context.fill();
  }
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 20);
  return Array.from({ length: steps }, (_, i) => around(along((i + 0.5) / steps), 5));
}

function drawStation(context: Context, at: ScreenPoint, color: string, frame: MarksFrame): void {
  circle(context, at.x, at.y, 6.5);
  context.fillStyle = frame.palette.surface;
  context.fill();
  context.strokeStyle = context.fillStyle = color;
  context.lineWidth = 2;
  context.stroke();
  circle(context, at.x, at.y, 2.6);
  context.fill();
}

function drawSatellite(
  context: Context,
  { x, y }: ScreenPoint,
  radius: number,
  focused: boolean,
  palette: MapPalette,
): void {
  context.save();
  context.translate(x, y);
  context.shadowColor = focused ? palette.focus : 'rgba(0, 0, 0, 0.3)';
  context.shadowBlur = focused ? 16 : 6;
  circle(context, 0, 0, radius);
  context.fillStyle = palette.surface;
  context.fill();
  context.shadowColor = 'transparent';
  context.lineWidth = focused ? 2.6 : 1.3;
  context.strokeStyle = focused ? palette.focus : palette.border;
  context.stroke();
  // The body between two panels, in a field of 32 by 32.
  const size = (radius * 1.16) / 32;
  context.rotate(-40 / (360 / TURN));
  context.scale(size, size);
  context.strokeStyle = focused ? palette.focus : palette.muted;
  context.lineWidth = (focused ? 1.6 : 1.3) / size;
  context.beginPath();
  context.rect(-4, -5, 8, 10);
  context.rect(-16, -4.5, 9, 9);
  context.rect(7, -4.5, 9, 9);
  context.stroke();
  context.restore();
}

/** The same shapes as in the Alarms view: an octagon for an alarm, a triangle for a warning. */
function drawBadge(
  context: Context,
  x: number,
  y: number,
  condition: Condition,
  color: string,
  { palette }: MarksFrame,
): void {
  const corners: readonly (readonly [number, number])[] =
    condition === 'alarm'
      ? Array.from({ length: 8 }, (_, i) => {
          const angle = ((i + 0.5) / 8) * TURN;
          return [Math.cos(angle) * 7.5, Math.sin(angle) * 7.5] as const;
        })
      : [
          [0, -8],
          [8.5, 6.5],
          [-8.5, 6.5],
        ];
  context.save();
  context.translate(x, y);
  context.beginPath();
  for (const [cx, cy] of corners) context.lineTo(cx, cy);
  context.closePath();
  context.strokeStyle = palette.surface;
  context.lineWidth = 4;
  context.stroke();
  context.fillStyle = color;
  context.fill();
  context.lineWidth = 1.8;
  context.beginPath();
  context.moveTo(0, -3.5);
  context.lineTo(0, 0.8);
  context.moveTo(0, 3.8);
  context.lineTo(0, 3.9);
  context.stroke();
  context.restore();
}

function drawName(context: Context, box: Box, name: Name, { palette, font }: MarksFrame): void {
  if (name.focused) {
    context.save();
    context.shadowColor = 'rgba(0, 0, 0, 0.25)';
    context.shadowBlur = 10;
    context.shadowOffsetY = 2;
    context.fillStyle = palette.surface;
    context.beginPath();
    context.roundRect(box.left, box.top, box.right - box.left, box.bottom - box.top, 8);
    context.fill();
    context.restore();
    context.strokeStyle = palette.grid;
    context.lineWidth = 1;
    context.stroke();
  }
  const fonts = fontsOf(name, font);
  const left = box.left + paddingOf(name);
  const middle = (box.top + box.bottom) / 2;
  const write = (text: string, y: number, style: string, color: string) => {
    context.font = style;
    context.textBaseline = 'middle';
    if (!name.focused) {
      // An edge around the letters keeps them readable over coasts and orbits.
      context.strokeStyle = palette.surface;
      context.lineWidth = 3.5;
      context.strokeText(text, left, y);
    }
    context.fillStyle = color;
    context.fillText(text, left, y);
  };
  const offset = name.note ? (name.focused ? 8.5 : 7.5) : 0;
  write(name.name, middle - offset, fonts.name, name.station ? palette.muted : palette.text);
  if (name.note) write(name.note, middle + offset, fonts.note, name.noteColor);
}
