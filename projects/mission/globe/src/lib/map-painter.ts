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
  | 'lineJoin'
  | 'lineTo'
  | 'lineWidth'
  | 'moveTo'
  | 'setLineDash'
  | 'stroke'
  | 'strokeStyle'
>;

/** Paints the equirectangular base map (180° W on the left): sea, grid, land and coasts. */
export function paintBaseMap(
  context: MapContext,
  width: number,
  height: number,
  palette: MapPalette,
): void {
  const x = (longitude: number) => ((longitude + 180) / 360) * width;
  const y = (latitude: number) => ((90 - latitude) / 180) * height;
  context.fillStyle = palette.ocean;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = palette.grid;
  context.lineWidth = Math.max(1, width / 2048);
  context.beginPath();
  for (let longitude = -150; longitude < 180; longitude += 30) {
    context.moveTo(x(longitude), 0);
    context.lineTo(x(longitude), height);
  }
  for (let latitude = -60; latitude < 90; latitude += 30) {
    context.moveTo(0, y(latitude));
    context.lineTo(width, y(latitude));
  }
  context.stroke();

  context.fillStyle = palette.land;
  context.beginPath();
  forEachPoint((lon, lat, first) => {
    if (first) context.moveTo(x(lon), y(lat));
    else context.lineTo(x(lon), y(lat));
  });
  context.fill();

  // The outlines are cut along the map's edges; those cuts are not coasts.
  context.strokeStyle = palette.coast;
  context.lineWidth = Math.max(0.75, width / 1600);
  context.lineJoin = 'round';
  context.beginPath();
  let edge = false;
  forEachPoint((lon, lat, first) => {
    const onEdge = Math.abs(lon) >= 180 || lat <= -90;
    if (first || (edge && onEdge)) context.moveTo(x(lon), y(lat));
    else context.lineTo(x(lon), y(lat));
    edge = onEdge;
  });
  context.stroke();
}

function forEachPoint(visit: (longitude: number, latitude: number, first: boolean) => void): void {
  for (const ring of LAND) {
    for (let i = 0; i + 1 < ring.length; i += 2) {
      visit((ring[i] ?? 0) / 10, (ring[i + 1] ?? 0) / 10, i === 0);
    }
  }
}

/** Shades the half of an equirectangular map that is in the night. */
export function paintNight(
  context: MapContext,
  width: number,
  height: number,
  palette: MapPalette,
  sun: GeoPoint,
): void {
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
