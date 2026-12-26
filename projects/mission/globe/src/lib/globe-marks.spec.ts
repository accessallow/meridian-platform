import { GroundStation, Satellite } from '@mc/model';
import { GlobeMarks, MarksFrame } from './globe-marks';
import { SatelliteStatus } from './mission-scene';
import { mapPalette } from './palette';

const satellite = (name: string) => ({ id: name, name }) as Satellite;
const [FOCUSED, OTHER, HIDDEN] = [satellite('Focused'), satellite('Other'), satellite('Hidden')];
const STATION = { id: 'station', name: 'Station' } as GroundStation;
const status = (of: Satellite, rest: Partial<SatelliteStatus> = {}): SatelliteStatus => ({
  satellite: of,
  condition: 'nominal',
  note: '',
  station: null,
  ...rest,
});

/** The texts that are written on the canvas, with their colours. */
function written(frame: Partial<MarksFrame>): Record<string, string> {
  const texts: Record<string, string> = {};
  const target: Record<string, unknown> = {
    measureText: (text: string) => ({ width: text.length * 7 }),
    fillText: (text: string) => {
      texts[text] = String(target['fillStyle']);
    },
  };
  const context = new Proxy(target, {
    get: (all, name) => all[String(name)] ?? (() => undefined),
  });
  const canvas = document.createElement('canvas');
  vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  new GlobeMarks(canvas).paint({
    width: 600,
    height: 400,
    palette: mapPalette((name) => name),
    font: 'sans-serif',
    satellites: [
      { satellite: FOCUSED, at: { x: 300, y: 200, hidden: false } },
      { satellite: OTHER, at: { x: 100, y: 100, hidden: false } },
      { satellite: HIDDEN, at: { x: 500, y: 100, hidden: true } },
    ],
    stations: [{ station: STATION, at: { x: 300, y: 320, hidden: false } }],
    status: [status(FOCUSED), status(OTHER), status(HIDDEN)],
    focused: FOCUSED,
    focusState: null,
    project: () => ({ x: 0, y: 0, hidden: true }),
    now: 0,
    ...frame,
  });
  return texts;
}

describe('GlobeMarks', () => {
  it('names what is in view, and nothing behind the Earth', () => {
    expect(Object.keys(written({})).sort()).toEqual(['Focused', 'Other', 'Station']);
  });

  it('says in words what is wrong and who is in contact', () => {
    const texts = written({
      status: [
        status(FOCUSED, { condition: 'alarm', note: 'Battery 45 %', station: STATION }),
        status(OTHER, { condition: 'warning', note: 'Warning' }),
      ],
    });
    expect(texts['Battery 45 %']).toBe('color-danger');
    expect(texts['Warning']).toBe('color-warning');
    expect(texts['In contact']).toBe('color-flow-telemetry');
  });

  it('shows a contact only while both ends are in view', () => {
    const texts = written({
      status: [status(FOCUSED), status(OTHER), status(HIDDEN, { station: STATION })],
    });
    expect(texts).not.toHaveProperty('In contact');
  });
});
