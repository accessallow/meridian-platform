import { Box, LabelRequest, placeLabels } from './label-layout';

const AREA: Box = { left: 0, top: 0, right: 400, bottom: 300 };
const label = (key: string, x: number, y: number): LabelRequest => ({
  key,
  x,
  y,
  gap: 10,
  width: 60,
  height: 20,
});

describe('placeLabels', () => {
  it('puts a name to the right of its mark when there is room', () => {
    const placed = placeLabels([label('a', 100, 100)], [], AREA, new Map());
    expect(placed.get('a')).toEqual({ left: 110, top: 90, right: 170, bottom: 110 });
  });

  it('keeps names inside the area and clear of each other', () => {
    const requests = [label('edge', 380, 100), label('a', 100, 100), label('b', 105, 104)];
    const placed = placeLabels(requests, [], AREA, new Map());
    expect(placed.get('edge')?.right).toBe(370);
    const [a, b] = [placed.get('a'), placed.get('b')];
    if (!a || !b) throw new Error('Both have room');
    expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(
      true,
    );
  });

  it('leaves out a name for which there is no room', () => {
    const wall: Box = { left: 0, top: 0, right: 400, bottom: 300 };
    expect(placeLabels([label('a', 100, 100)], [wall], AREA, new Map()).size).toBe(0);
  });

  it('stays on its side until that side is taken', () => {
    const sides = new Map<string, number>();
    const block: Box = { left: 110, top: 80, right: 180, bottom: 120 };
    const moved = placeLabels([label('a', 100, 100)], [block], AREA, sides).get('a');
    expect(moved?.right).toBe(90);
    // The right side is free again, but there is no reason to move.
    expect(placeLabels([label('a', 100, 100)], [], AREA, sides).get('a')).toEqual(moved);
  });
});
