/** A rectangle on the screen, in CSS pixels. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A name that wants a place next to its mark. */
export interface LabelRequest {
  readonly key: string;
  /** The middle of the mark. */
  readonly x: number;
  readonly y: number;
  /** How far from the middle the name stays. */
  readonly gap: number;
  readonly width: number;
  readonly height: number;
}

const overlap = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The places around a mark, the best one first. */
function places({ x, y, gap, width, height }: LabelRequest): Box[] {
  const corners: [number, number][] = [
    [gap, -height / 2],
    [-gap - width, -height / 2],
    [-width / 2, gap],
    [-width / 2, -gap - height],
    [gap, gap / 2],
    [gap, -gap / 2 - height],
    [-gap - width, gap / 2],
    [-gap - width, -gap / 2 - height],
  ];
  return corners.map(([dx, dy]) => ({
    left: x + dx,
    top: y + dy,
    right: x + dx + width,
    bottom: y + dy + height,
  }));
}

/**
 * Finds a place for each name, in the order given, so that none covers another, one of the
 * `taken` boxes, or leaves `area`. A name keeps the side it had in `sides`, which is updated,
 * while that side is free, so names do not jump about. A name without a free place is left out.
 */
export function placeLabels(
  requests: readonly LabelRequest[],
  taken: readonly Box[],
  area: Box,
  sides: Map<string, number>,
): ReadonlyMap<string, Box> {
  const used = [...taken];
  const found = new Map<string, Box>();
  for (const request of requests) {
    const options = places(request);
    const free = (box: Box | undefined): box is Box =>
      box !== undefined &&
      box.left >= area.left &&
      box.top >= area.top &&
      box.right <= area.right &&
      box.bottom <= area.bottom &&
      !used.some((other) => overlap(box, other));
    const kept = sides.get(request.key) ?? 0;
    const side = free(options[kept]) ? kept : options.findIndex(free);
    const box = options[side];
    if (!box) continue;
    sides.set(request.key, side);
    used.push(box);
    found.set(request.key, box);
  }
  return found;
}
