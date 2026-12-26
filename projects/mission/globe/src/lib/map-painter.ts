import { GeoPoint, terminatorLatitude } from '@mc/orbit';
import { LAND } from './land-data';
import { MapPalette } from './palette';

/** The part of a 2D canvas context that the painters use. */
export type MapContext = Pick<
  CanvasRenderingContext2D,
  | 'beginPath'
  | 'closePath'
  | 'fill'
  | 'fillRect'
  | 'fillStyle'
  | 'globalCompositeOperation'
  | 'lineJoin'
  | 'lineTo'
  | 'lineWidth'
  | 'moveTo'
  | 'setLineDash'
  | 'stroke'
  | 'strokeStyle'
>;

/**
 * Paints the equirectangular base map (180° W on the left): sea, grid, land and coasts. The grid
 * has a line every `step` degrees.
 */
export function paintBaseMap(
  context: MapContext,
  width: number,
  height: number,
  palette: MapPalette,
  step = 30,
): void {
  const x = (longitude: number) => ((longitude + 180) / 360) * width;
  const y = (latitude: number) => ((90 - latitude) / 180) * height;
  context.fillStyle = palette.ocean;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = palette.grid;
  context.lineWidth = Math.min(2, Math.max(1, width / 2048));
  context.beginPath();
  for (let longitude = step - 180; longitude < 180; longitude += step) {
    context.moveTo(x(longitude), 0);
    context.lineTo(x(longitude), height);
  }
  for (let latitude = step - 90; latitude < 90; latitude += step) {
    context.moveTo(0, y(latitude));
    context.lineTo(width, y(latitude));
  }
  context.stroke();

  context.fillStyle = palette.land;
  context.beginPath();
  for (const { points } of outlines()) {
    points.forEach(([lon, lat], i) => {
      if (i === 0) context.moveTo(x(lon), y(lat));
      else context.lineTo(x(lon), y(lat));
    });
  }
  context.fill();

  // Most outlines are cut along the map's edges; those cuts are not coasts.
  context.strokeStyle = palette.coast;
  context.lineWidth = Math.min(2.6, Math.max(0.75, width / 1600));
  context.lineJoin = 'round';
  context.beginPath();
  for (const { points, across } of outlines()) {
    let edge = false;
    points.forEach(([lon, lat], i) => {
      const onEdge = !across && (Math.abs(lon) >= 180 || lat <= -90);
      if (i === 0 || (edge && onEdge)) context.moveTo(x(lon), y(lat));
      else context.lineTo(x(lon), y(lat));
      edge = onEdge;
    });
  }
  context.stroke();
}

interface Outline {
  readonly points: readonly (readonly [longitude: number, latitude: number])[];
  /** It crosses 180° of longitude, and part of it is beyond the edge of the map. */
  readonly across: boolean;
}

/**
 * The outlines of the land. One that crosses 180° of longitude without being cut there goes on
 * beyond the edge of the map, and comes a second time, a whole turn away, for its other part.
 */
export function outlines(land: readonly (readonly number[])[] = LAND): Outline[] {
  return land.flatMap((ring): Outline[] => {
    const points: [number, number][] = [];
    let turn = 0;
    for (let i = 0; i + 1 < ring.length; i += 2) {
      const longitude = (ring[i] ?? 0) / 10;
      const step = i === 0 ? 0 : longitude - (ring[i - 2] ?? 0) / 10;
      if (Math.abs(step) > 180) turn -= Math.sign(step) * 360;
      points.push([longitude + turn, (ring[i + 1] ?? 0) / 10]);
    }
    const longitudes = points.map(([longitude]) => longitude);
    const [least, most] = [Math.min(...longitudes), Math.max(...longitudes)];
    if (most - least >= 360) {
      // Antarctica goes once around the Earth: it is closed along the South Pole.
      points.push([most, -90], [least, -90]);
      return [{ points, across: false }];
    }
    if (least >= -180 && most <= 180) return [{ points, across: false }];
    const other = most > 180 ? -360 : 360;
    return [
      { points, across: true },
      { points: points.map(([lon, lat]): [number, number] => [lon + other, lat]), across: true },
    ];
  });
}

/** Shades the half of an equirectangular map that is in the night. */
export function paintNight(
  context: MapContext,
  width: number,
  height: number,
  palette: MapPalette,
  sun: GeoPoint,
): void {
  context.globalCompositeOperation = 'multiply';
  context.fillStyle = palette.night;
  context.beginPath();
  // With the Sun over the northern half, the South Pole is dark, and the other way round.
  const dark = sun.latitude >= 0 ? height : 0;
  context.moveTo(0, dark);
  for (let longitude = -180; longitude <= 180; longitude += 3) {
    const latitude = terminatorLatitude(sun, longitude);
    context.lineTo(((longitude + 180) / 360) * width, ((90 - latitude) / 180) * height);
  }
  context.lineTo(width, dark);
  context.closePath();
  context.fill();
  context.globalCompositeOperation = 'source-over';
}

/**
 * Cuts a path on the globe where it crosses the map's edge (180° of longitude), so that no line
 * is drawn back across the whole map. Each piece reaches the edge it leaves or enters by.
 */
export function splitAtEdge(points: readonly GeoPoint[]): GeoPoint[][] {
  const pieces: GeoPoint[][] = [];
  let piece: GeoPoint[] = [];
  points.forEach((point, i) => {
    const previous = points[i - 1];
    if (previous && Math.abs(point.longitude - previous.longitude) > 180) {
      const side = previous.longitude > 0 ? 180 : -180;
      const unwrapped = point.longitude + 2 * side;
      const share = (side - previous.longitude) / (unwrapped - previous.longitude || 1);
      const latitude = previous.latitude + (point.latitude - previous.latitude) * share;
      piece.push({ latitude, longitude: side });
      pieces.push(piece);
      piece = [{ latitude, longitude: -side }];
    }
    piece.push(point);
  });
  if (piece.length > 0) pieces.push(piece);
  return pieces;
}

/** How to stroke a path. */
export interface LineStyle {
  readonly color: string;
  readonly width: number;
  readonly dash?: readonly number[];
}

/** Strokes a path of places on an equirectangular map. */
export function paintPath(
  context: MapContext,
  width: number,
  height: number,
  points: readonly GeoPoint[],
  style: LineStyle,
): void {
  context.strokeStyle = style.color;
  context.lineWidth = style.width;
  context.setLineDash([...(style.dash ?? [])]);
  context.beginPath();
  for (const piece of splitAtEdge(points)) {
    piece.forEach((point, i) => {
      const x = ((point.longitude + 180) / 360) * width;
      const y = ((90 - point.latitude) / 180) * height;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
  }
  context.stroke();
  context.setLineDash([]);
}
