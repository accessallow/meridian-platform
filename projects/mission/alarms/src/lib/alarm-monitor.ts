import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import { NotificationService } from '@meridian/notifications';
import {
  Alarm,
  AlarmLog,
  AlarmReport,
  AlarmSource,
  Condition,
  conditionName,
  conditionOf,
  Fleet,
  formatMissionTime,
  formatValue,
  Satellite,
  Severity,
  TelemetryPoint,
  TelemetrySource,
} from '@mc/model';
import { AlarmRequests } from './alarm-requests';
import { LimitWatch } from './limit-watch';

const MINUTE = 60_000;

/** An alarm as the monitor keeps it. */
class RaisedAlarm implements Alarm {
  readonly id: string;
  readonly severity;
  readonly value;
  readonly clearedAt = signal<number | null>(null);
  readonly acknowledged = signal(false);
  readonly shelvedUntil = signal<number | null>(null);

  constructor(
    readonly satellite: Satellite,
    readonly point: TelemetryPoint,
    readonly raisedAt: number,
    severity: Severity,
    value: number,
    readonly report: AlarmReport | null = null,
  ) {
    this.id = report?.id ?? `${satellite.id}/${point.id}/${String(raisedAt)}`;
    this.severity = signal(severity);
    this.value = signal(value);
  }
}

/** One telemetry point under watch, with its alarm while there is one. */
interface Channel {
  readonly watch: LimitWatch;
  alarm: RaisedAlarm | null;
}

/**
 * The alarm log. It looks at every sample of every point that has limits, however many arrive at
 * a time, so an alarm carries the mission time of the sample and not of the moment it was seen.
 * Other modules raise alarms through an {@link AlarmSource}.
 */
@Injectable()
export class AlarmMonitor implements AlarmLog {
  private readonly lookup = inject(DefaultLookup);
  private readonly telemetry = lookupSignal(TelemetrySource, this.lookup);
  private readonly fleet = lookupSignal(Fleet, this.lookup);
  private readonly sources = this.lookup.result(AlarmSource).instances;
  private readonly notifications = inject(NotificationService);
  private readonly requests = inject(AlarmRequests);
  private readonly channels = new Map<string, Channel>();
  private readonly alarms = signal<readonly RaisedAlarm[]>([]);
  private checked = -Infinity;

  readonly all = this.alarms.asReadonly();
  readonly open = computed(() => {
    const now = this.telemetry()?.updated() ?? 0;
    return this.alarms().filter(
      (a) => !(a.clearedAt() !== null && a.acknowledged()) && (a.shelvedUntil() ?? 0) <= now,
    );
  });

  constructor() {
    effect(() => {
      const [telemetry, fleet] = [this.telemetry(), this.fleet()];
      const now = telemetry?.updated();
      const satellites = fleet?.satellites() ?? [];
      if (!telemetry || now === undefined) return;
      untracked(() => {
        this.check(telemetry, satellites, now);
      });
    });
    effect(() => {
      const reports = this.sources().flatMap((source) => source.reports());
      untracked(() => {
        this.follow(reports);
      });
    });
  }

  condition(satelliteId: string): Condition {
    const active = this.alarms().filter(
      (a) => a.satellite.id === satelliteId && a.clearedAt() === null,
    );
    if (active.some((a) => a.severity() === 'alarm')) return 'alarm';
    return active.length > 0 ? 'warning' : 'nominal';
  }

  acknowledge(alarm: Alarm): void {
    this.own(alarm)?.acknowledged.set(true);
  }

  show(alarm: Alarm): void {
    this.requests.show(this.own(alarm) ?? alarm);
  }

  shelve(alarm: Alarm, minutes: number): void {
    const now = untracked(() => this.telemetry()?.updated() ?? 0);
    this.own(alarm)?.shelvedUntil.set(minutes > 0 ? now + minutes * MINUTE : null);
  }

  private own(alarm: Alarm): RaisedAlarm | undefined {
    return untracked(this.alarms).find((a) => a.id === alarm.id);
  }

  private check(telemetry: TelemetrySource, satellites: readonly Satellite[], now: number): void {
    const after = this.checked;
    this.checked = now;
    for (const satellite of satellites) {
      for (const point of telemetry.points) {
        if (!point.limits) continue;
        const channel = this.channel(`${satellite.id}/${point.id}`);
        const { times, values } = telemetry.samples(satellite.id, point.id, after, now);
        values.forEach((value, i) => {
          const event = channel.watch.next(conditionOf(point, value), times[i] ?? now, value);
          if (event?.kind === 'cleared') {
            channel.alarm?.clearedAt.set(event.at);
            channel.alarm = null;
          } else if (event) {
            this.raise(channel, satellite, point, event);
          }
        });
      }
    }
  }

  /** Brings the alarms of the sources in line with what they report now. */
  private follow(reports: readonly AlarmReport[]): void {
    const reported = new Set(reports.map((r) => r.id));
    if (this.alarms().some((a) => a.report && !reported.has(a.id))) {
      this.alarms.update((alarms) => alarms.filter((a) => !a.report || reported.has(a.id)));
    }
    for (const report of reports) {
      const { id, satellite, point, severity, value, raisedAt, clearedAt } = report;
      let alarm = this.alarms().find((a) => a.id === id);
      const before = alarm?.severity();
      if (!alarm) {
        alarm = new RaisedAlarm(satellite, point, raisedAt, severity, value, report);
        this.add(alarm);
      }
      alarm.severity.set(severity);
      alarm.value.set(value);
      alarm.clearedAt.set(clearedAt);
      if (clearedAt === null && before !== 'alarm' && before !== severity) {
        alarm.acknowledged.set(false);
        this.notify(alarm, { severity, value, at: raisedAt }, report.detail);
      }
    }
  }

  /** Newest first; an alarm of a source may be older than the newest. */
  private add(alarm: RaisedAlarm): void {
    this.alarms.update((alarms) => [alarm, ...alarms].sort((a, b) => b.raisedAt - a.raisedAt));
  }

  private channel(key: string): Channel {
    let channel = this.channels.get(key);
    if (!channel) {
      channel = { watch: new LimitWatch(), alarm: null };
      this.channels.set(key, channel);
    }
    return channel;
  }

  private raise(
    channel: Channel,
    satellite: Satellite,
    point: TelemetryPoint,
    event: { readonly severity: Severity; readonly at: number; readonly value: number },
  ): void {
    if (channel.alarm) {
      channel.alarm.severity.set(event.severity);
      channel.alarm.value.set(event.value);
      channel.alarm.acknowledged.set(false);
    } else {
      const { severity, at, value } = event;
      channel.alarm = new RaisedAlarm(satellite, point, at, severity, value);
      this.add(channel.alarm);
    }
    this.notify(channel.alarm, event);
  }

  private notify(
    alarm: RaisedAlarm,
    event: { readonly severity: Severity; readonly at: number; readonly value: number },
    detail?: string,
  ): void {
    const { satellite, point } = alarm;
    if ((alarm.shelvedUntil() ?? 0) > event.at) return;
    this.notifications.notify({
      title: `${satellite.name}: ${point.name} ${conditionName(event.severity).toLowerCase()}`,
      detail: detail ?? `${formatValue(point, event.value)} at ${formatMissionTime(event.at)} UTC`,
      category: event.severity === 'alarm' ? 'error' : 'warning',
      actions: [
        {
          label: 'Show',
          perform: () => {
            this.show(alarm);
          },
        },
      ],
    });
  }
}
