import { Component, computed, input } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import {
  CommandLink,
  Condition,
  conditionName,
  conditionOf,
  formatMissionTime,
  formatValue,
  PassPlan,
  Satellite,
  TelemetrySource,
} from '@mc/model';
import { PART_ICONS, SATELLITE_ICON } from './flow-icons';
import {
  AIR,
  DATA_LINES,
  DRAWING,
  Equipment,
  EQUIPMENT,
  OPERATOR,
  powerLines,
  Round,
  SPACECRAFT,
  STATION,
  Traffic,
  TrafficKind,
} from './plant';

const TASKS: Readonly<Record<TrafficKind, string>> = {
  command: 'Sending',
  telemetry: 'Reading',
  search: 'Waiting',
  operator: 'At work',
};
const WORST: readonly Condition[] = ['alarm', 'warning', 'nominal'];

interface Part extends Round {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly tone: string;
  readonly value: string;
  readonly condition: Condition;
  /** How much of its ring is filled, from 0 to 1. */
  readonly share: number;
}

/** Where the texts of a part go. */
function textOf({ r, text }: Round) {
  switch (text) {
    case 'below':
      return { x: 0, name: r + 25, value: r + 46, anchor: 'middle' };
    case 'above':
      return { x: 0, name: -r - 35, value: -r - 14, anchor: 'middle' };
    case 'right':
      return { x: r + 14, name: -5, value: 16, anchor: 'start' };
  }
}

/**
 * The diagram of the Flow view: operator, ground station and the equipment around the computer of a
 * satellite, with live values, the power that goes between them, and what the running step sends or
 * reads. The Telemetry view has the same values as text.
 */
@Component({
  selector: 'mc-plant-mimic',
  templateUrl: './plant-mimic.html',
  styleUrl: './plant-mimic.css',
  host: { '[class.paused]': 'paused()' },
})
export class PlantMimic {
  readonly satellite = input.required<Satellite | null>();
  /** What the running step sends or reads. */
  readonly traffic = input<Traffic | null>(null);
  /** Whether {@link traffic} is where the run ended without success. */
  readonly failed = input(false);
  /** Whether the operator is asked for a decision. */
  readonly deciding = input(false);
  /** Stops everything that moves. */
  readonly paused = input(false);

  private readonly telemetry = lookupSignal(TelemetrySource);
  private readonly link = lookupSignal(CommandLink);
  private readonly plan = lookupSignal(PassPlan);

  protected readonly drawing = DRAWING;
  protected readonly spacecraft = SPACECRAFT;
  protected readonly dataLines = DATA_LINES;
  protected readonly air = AIR;
  protected readonly satelliteIcon = SATELLITE_ICON;

  protected readonly station = computed(() => {
    const satellite = this.satellite();
    return satellite ? (this.link()?.contact(satellite.id) ?? null) : null;
  });
  protected readonly power = computed(() => powerLines((id) => this.value(id)));

  protected readonly parts = computed(() => {
    const traffic = this.traffic();
    const operating = this.deciding() || traffic?.kind === 'operator';
    const look = (id: string) => {
      if (id === 'operator') return operating ? 'active operator' : '';
      if (traffic?.equipment !== id) return '';
      return `active ${this.failed() ? 'failed' : traffic.kind}`;
    };
    return [this.operatorPart(), this.stationPart(), ...this.equipment()].map((part) => ({
      ...part,
      look: look(part.id),
      at: textOf(part),
    }));
  });

  private readonly equipment = computed(() => EQUIPMENT.map((item) => this.partOf(item)));

  protected readonly label = computed(() => {
    const name = this.satellite()?.name ?? 'No satellite';
    const station = this.station();
    return [
      `Diagram of ${name}, ${station ? `in contact with ${station.name}` : 'not in contact'}.`,
      ...this.equipment()
        .filter((e) => e.condition !== 'nominal')
        .map((e) => `${e.name}: ${conditionName(e.condition)}, ${e.value}.`),
    ].join(' ');
  });

  private operatorPart(): Part {
    const traffic = this.traffic();
    const task = traffic && !this.failed() ? TASKS[traffic.kind] : 'Idle';
    return {
      ...OPERATOR,
      ...{ id: 'operator', name: 'Operator', icon: PART_ICONS.operator, tone: 'operator' },
      ...{ value: this.deciding() ? 'Go?' : task, condition: 'nominal', share: 0 },
    };
  }

  private stationPart(): Part {
    const station = this.station();
    const next = this.plan()
      ?.upcoming()
      .find((p) => p.satellite.id === this.satellite()?.id);
    const silent = next ? `Next ${formatMissionTime(next.start).slice(11, 16)}` : 'No contact';
    return {
      ...STATION,
      ...{ id: 'station', icon: PART_ICONS.station, tone: 'radio', condition: 'nominal', share: 0 },
      name: station?.name ?? 'Ground station',
      value: station ? 'In contact' : silent,
    };
  }

  private partOf(item: Equipment): Part {
    const readings = item.points.flatMap((id) => {
      const point = this.telemetry()?.points.find((p) => p.id === id);
      if (!point) return [];
      const value = this.value(id);
      return { id, value, text: formatValue(point, value), condition: conditionOf(point, value) };
    });
    const [main] = readings;
    const condition = WORST.find((c) => readings.some((r) => r.condition === c)) ?? 'nominal';
    // What the step is about, or what is wrong, is worth more than the main value.
    const told =
      readings.find((r) => r.id === this.traffic()?.point) ??
      readings.find((r) => r.condition === condition) ??
      main;
    const figure = main && !Number.isNaN(main.value) ? main.value : 0;
    const share = { share: figure / 100, on: figure, none: 0 }[item.ring];
    return {
      ...item,
      icon: PART_ICONS[item.id],
      value: told && !Number.isNaN(told.value) ? told.text : item.id === 'radio' ? 'Silent' : '–',
      condition,
      share: Math.max(0, Math.min(1, share)),
    };
  }

  private value(pointId: string): number {
    const satellite = this.satellite();
    return satellite ? (this.telemetry()?.value(satellite.id, pointId) ?? NaN) : NaN;
  }
}
