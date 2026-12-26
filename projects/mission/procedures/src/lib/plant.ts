import { TelemetryPoint } from '@mc/model';
import { Step } from './procedure';

/** A part of a satellite in the Flow view. */
export type EquipmentId =
  'array' | 'battery' | 'bus' | 'radio' | 'computer' | 'heater' | 'payload' | 'attitude';

/** A round part of the drawing. */
export interface Round {
  readonly x: number;
  readonly y: number;
  /** The radius of its ring. */
  readonly r: number;
  /** Where its name and value stand: below it, unless a line goes there. */
  readonly text: 'below' | 'above' | 'right';
}

/** What a colour stands for: the kind of thing a part deals with. */
export type Tone = 'radio' | 'power' | 'heat' | 'computer' | 'data' | 'motion';

/** A part of the satellite: where it is drawn, and which telemetry and commands belong to it. */
export interface Equipment extends Round {
  readonly id: EquipmentId;
  readonly name: string;
  readonly tone: Tone;
  /** The telemetry points it answers for. The first is its main one. */
  readonly points: readonly string[];
  /** What its ring shows: the main value as a part of 100, or whether that is on. */
  readonly ring: 'share' | 'on' | 'none';
  /** The first parts of the ids of its commands, for example `heater` of `heater.reset`. */
  readonly commands: readonly string[];
}

const RADIUS = 42;
const HUB = { x: 480, y: 250, r: 58 } as const;

export const DRAWING = { width: 790, height: 500 } as const;
export const SPACECRAFT = { x: 170, y: 4, width: 616, height: 492 } as const;
export const STATION: Round = { x: 78, y: 250, r: RADIUS, text: 'above' };
export const OPERATOR: Round = { x: 78, y: 402, r: RADIUS, text: 'below' };

type Where = Pick<Equipment, 'x' | 'y'> & Partial<Round>;
type What = Pick<Equipment, 'tone' | 'points'> & Partial<Pick<Equipment, 'ring' | 'commands'>>;

const equipment = (id: EquipmentId, name: string, where: Where, what: What): Equipment => ({
  ...{ id, name, r: RADIUS, text: 'below', ring: 'none', commands: [] },
  ...where,
  ...what,
});

/** The equipment of a satellite, around its computer. */
export const EQUIPMENT: readonly Equipment[] = [
  equipment('computer', 'Computer', HUB, {
    tone: 'computer',
    points: ['computer.load', 'computer.safe'],
    ring: 'share',
  }),
  equipment(
    'radio',
    'Radio',
    { x: 250, y: HUB.y },
    { tone: 'radio', points: ['comms.signal'], commands: ['comms', 'radio'] },
  ),
  equipment('array', 'Solar array', { x: 316, y: 118 }, { tone: 'power', points: ['power.array'] }),
  equipment(
    'battery',
    'Battery',
    { x: HUB.x, y: 74, text: 'right' },
    {
      tone: 'power',
      points: ['power.charge', 'power.current', 'thermal.battery'],
      ring: 'share',
    },
  ),
  equipment(
    'bus',
    'Main bus',
    { x: 644, y: 118 },
    { tone: 'power', points: ['power.voltage', 'power.load'] },
  ),
  equipment(
    'attitude',
    'Attitude',
    { x: 710, y: HUB.y },
    { tone: 'motion', points: ['attitude.error', 'attitude.wheel'], commands: ['attitude'] },
  ),
  equipment(
    'payload',
    'Payload',
    { x: 644, y: 382 },
    {
      tone: 'data',
      points: ['payload.storage', 'payload.recording', 'thermal.payload'],
      ring: 'share',
      commands: ['payload'],
    },
  ),
  equipment(
    'heater',
    'Battery heater',
    { x: 316, y: 382 },
    { tone: 'heat', points: ['thermal.heater'], ring: 'on', commands: ['heater'] },
  ),
];

function find(id: EquipmentId): Equipment {
  const found = EQUIPMENT.find((e) => e.id === id);
  if (!found) throw new Error(`There is no equipment ${id}.`);
  return found;
}

/** Where a telemetry point is measured. The computer answers for what is not drawn. */
export function equipmentOfPoint(point: TelemetryPoint): Equipment {
  return EQUIPMENT.find((e) => e.points.includes(point.id)) ?? find('computer');
}

/** What carries a command out. The computer does what is not for anything drawn. */
export function equipmentOfCommand(commandId: string): Equipment {
  const [part = ''] = commandId.split('.');
  return EQUIPMENT.find((e) => e.commands.includes(part)) ?? find('computer');
}

type Place = Pick<Round, 'x' | 'y'>;

/** A line through the middles of parts. The parts are drawn on top of it. */
const path = (...places: readonly Place[]) =>
  places.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'}${String(x)} ${String(y)}`).join('');

/** The parts from the operator to `target`. */
function way(target: Equipment): readonly Place[] {
  const toRadio = [OPERATOR, STATION, find('radio')];
  if (target.id === 'radio') return toRadio;
  return target.id === 'computer' ? [...toRadio, target] : [...toRadio, HUB, target];
}

/** The radio link: the only line that is not always there. */
export const AIR = path(STATION, find('radio'));
/** The lines that only carry commands and telemetry. */
export const DATA_LINES = path(OPERATOR, STATION) + path(find('radio'), HUB);

/** What goes along the lines while a step runs. */
export type TrafficKind = 'command' | 'telemetry' | 'search' | 'operator';

export interface Traffic {
  readonly kind: TrafficKind;
  /** The part of the satellite at its end. */
  readonly equipment: EquipmentId | null;
  /** The telemetry point it is about. */
  readonly point: string | null;
  /** From where it comes to where it goes, as SVG path data. `null` if it goes nowhere. */
  readonly path: string | null;
  /** In words. */
  readonly text: string;
}

/**
 * What a step moves, and between which parts. Without `contact` nothing comes from the satellite:
 * the step reads what arrived last.
 */
export function trafficOf({ action }: Step, contact: boolean): Traffic | null {
  const byOperator = (text: string): Traffic => ({
    ...{ kind: 'operator', equipment: null, point: null, path: null, text },
  });
  switch (action?.kind) {
    case 'send': {
      const target = equipmentOfCommand(action.command.id);
      return {
        kind: 'command',
        equipment: target.id,
        point: null,
        path: path(...way(target)),
        text: `Command to ${target.name}: ${action.command.name}`,
      };
    }
    case 'check':
    case 'verify': {
      const { point } = action.comparison;
      const source = equipmentOfPoint(point);
      return {
        kind: 'telemetry',
        equipment: source.id,
        point: point.id,
        path: contact ? path(...[...way(source)].reverse()) : null,
        text: `${contact ? 'Telemetry' : 'Latest telemetry'} from ${source.name}: ${point.name}`,
      };
    }
    case 'wait':
      return action.duration === 'contact'
        ? {
            kind: 'search',
            equipment: 'radio',
            point: null,
            path: AIR,
            text: 'Waiting for the satellite to rise over a ground station',
          }
        : byOperator('Waiting');
    case 'confirm':
      return byOperator('The operator decides');
    case 'note':
      return byOperator('A note to the operator');
    default:
      return null;
  }
}

/** A line of the power system, and how power goes along it now. */
export interface PowerLine {
  readonly id: EquipmentId;
  /** In the direction of the power. */
  readonly path: string;
  readonly on: boolean;
}

/**
 * How power goes now: from the solar array and the battery inwards, and from there to whatever is
 * switched on. The battery takes power while it charges. `value` gives telemetry by point id.
 */
export function powerLines(value: (pointId: string) => number): readonly PowerLine[] {
  const from = (id: EquipmentId, on: boolean) => ({ id, on, path: path(find(id), HUB) });
  const to = (id: EquipmentId, on: boolean) => ({ id, on, path: path(HUB, find(id)) });
  const current = value('power.current');
  return [
    from('array', value('power.array') > 5),
    (current > 0 ? to : from)('battery', Math.abs(current) > 0.2),
    to('bus', true),
    to('attitude', true),
    to('payload', value('payload.recording') === 1),
    to('heater', value('thermal.heater') === 1),
  ];
}
