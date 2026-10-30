import {
  computed,
  effect,
  inject,
  Injectable,
  Signal,
  signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import { LocalizedMessage, MessageRef, StorageService } from '@meridian/core';

/** How insistently a notification is shown. */
export type NotificationPriority = 'low' | 'normal' | 'high';

/** What a notification is about; picks its icon and colour. */
export type NotificationCategory = 'info' | 'success' | 'warning' | 'error';

/** A button on a notification. */
export interface NotificationAction {
  readonly label: MessageRef;
  perform(): void | Promise<void>;
}

/** What to notify. */
export interface NotificationOptions {
  readonly title: MessageRef;
  /** A sentence below the title. */
  readonly detail?: MessageRef;
  /** Long text, such as a stack trace, shown on request in the notification centre. */
  readonly details?: string;
  /** Default `'info'`. */
  readonly category?: NotificationCategory;
  /**
   * `low` goes only to the notification centre; `normal` also shows a balloon that hides after
   * `timeoutMs`; `high` shows a balloon until it is dismissed. Default `'normal'`.
   */
  readonly priority?: NotificationPriority;
  readonly actions?: readonly NotificationAction[];
  /** How long a `normal` balloon shows, in milliseconds. Default 8000. */
  readonly timeoutMs?: number;
}

/** The most notifications the centre keeps. */
export const MAX_NOTIFICATIONS = 100;

/** Where the history is stored, through the `StorageService`. */
const STORAGE_NAMESPACE = 'meridian.notifications';
const STORAGE_KEY = 'history';

/** A notification as stored for the next session. Actions are code, so they are not kept. */
interface StoredNotification {
  readonly title: MessageRef;
  readonly detail: MessageRef | null;
  readonly details: string | null;
  readonly category: NotificationCategory;
  readonly time: number;
  readonly read: boolean;
}

let nextId = 0;

/** One notification, in the centre and possibly as a balloon. */
export class Notification {
  readonly id = `mp-notification-${String(++nextId)}`;
  readonly time: number;
  readonly title: MessageRef;
  readonly detail: MessageRef | null;
  readonly details: string | null;
  readonly category: NotificationCategory;
  readonly priority: NotificationPriority;
  readonly actions: readonly NotificationAction[];
  /** Whether the user has seen it in the centre. */
  readonly read = signal(false);
  /** Whether it shows as a balloon. */
  readonly balloon: Signal<boolean>;
  private readonly showsBalloon: WritableSignal<boolean>;
  private readonly timeoutMs: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private held = false;

  /**
   * @param earlier For a notification from an earlier session: when it came and whether it was
   *   read.
   */
  constructor(
    options: NotificationOptions,
    private readonly onRemove: (notification: Notification) => void,
    earlier?: { readonly time: number; readonly read: boolean },
  ) {
    this.time = earlier?.time ?? Date.now();
    this.read.set(earlier?.read ?? false);
    this.title = options.title;
    this.detail = options.detail ?? null;
    this.details = options.details ?? null;
    this.category = options.category ?? 'info';
    this.priority = options.priority ?? 'normal';
    this.actions = options.actions ?? [];
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.showsBalloon = signal(this.priority !== 'low');
    this.balloon = this.showsBalloon.asReadonly();
    this.startTimer();
  }

  /** Hides the balloon; the notification stays in the centre. */
  hideBalloon(): void {
    this.clearTimer();
    this.showsBalloon.set(false);
  }

  /** Keeps the balloon open while the pointer or focus is on it. */
  hold(): void {
    this.held = true;
    this.clearTimer();
  }

  /** Lets a held balloon hide again after its timeout. */
  release(): void {
    this.held = false;
    this.startTimer();
  }

  /** Removes the notification from the centre. */
  remove(): void {
    this.hideBalloon();
    this.onRemove(this);
  }

  private startTimer(): void {
    if (this.priority !== 'normal' || this.held || !untracked(this.showsBalloon)) return;
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.showsBalloon.set(false);
    }, this.timeoutMs);
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}

/**
 * Shows notifications as balloons above the status bar and keeps them in the notification
 * centre, opened from the status bar's bell: the `NotificationDisplayer` equivalent. The centre
 * keeps its history across reloads through the `StorageService`, without the actions, which
 * belong to the session that added them.
 *
 * @example
 * notifications.notify({
 *   title: 'Export finished',
 *   detail: '200 customers written to export.csv.',
 *   category: 'success',
 *   actions: [{ label: 'Show Output', perform: () => io.select() }],
 * });
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly storage = inject(StorageService);
  private readonly all = signal<readonly Notification[]>([]);
  private readonly open = signal(false);
  /** Set once the stored history is loaded, so that saving cannot overwrite it before. */
  private readonly loaded = signal(false);

  /** Every notification in the centre, newest first. */
  readonly notifications: Signal<readonly Notification[]> = this.all.asReadonly();
  /** How many notifications the user has not seen. */
  readonly unread: Signal<number> = computed(() => this.all().filter((n) => !n.read()).length);
  /** The notifications showing as balloons, oldest first. */
  readonly balloons: Signal<readonly Notification[]> = computed(() =>
    this.all()
      .filter((n) => n.balloon())
      .reverse(),
  );
  /** Whether the notification centre is open. */
  readonly centreOpen: Signal<boolean> = this.open.asReadonly();

  constructor() {
    void this.load();
    effect(() => {
      if (!this.loaded()) return;
      const history = this.all().map((n): StoredNotification => ({
        title: n.title,
        detail: n.detail,
        details: n.details,
        category: n.category,
        time: n.time,
        read: n.read(),
      }));
      untracked(() => {
        this.storage.set(STORAGE_NAMESPACE, STORAGE_KEY, history).catch(() => undefined);
      });
    });
  }

  /** Shows a notification. Safe to call from inside a `computed` or a log sink. */
  notify(options: NotificationOptions): Notification {
    return untracked(() => {
      const notification = new Notification(options, this.removeOne);
      this.all.update((all) => {
        const kept = [notification, ...all];
        for (const dropped of kept.slice(MAX_NOTIFICATIONS)) dropped.hideBalloon();
        return kept.slice(0, MAX_NOTIFICATIONS);
      });
      return notification;
    });
  }

  /** Opens or closes the notification centre. Opening it marks everything read. */
  setCentreOpen(open: boolean): void {
    this.open.set(open);
    if (open) this.markAllRead();
  }

  /** Marks every notification read. */
  markAllRead(): void {
    for (const notification of untracked(this.all)) notification.read.set(true);
  }

  /** Removes every notification. */
  clear(): void {
    for (const notification of untracked(this.all)) notification.hideBalloon();
    this.all.set([]);
  }

  private readonly removeOne = (notification: Notification): void => {
    this.all.update((all) => all.filter((x) => x !== notification));
  };

  /** Adds the stored history after any notifications of this session. */
  private async load(): Promise<void> {
    let stored: unknown;
    try {
      stored = await this.storage.get(STORAGE_NAMESPACE, STORAGE_KEY);
    } catch {
      stored = undefined;
    }
    const earlier = readHistory(stored).map(
      (n) =>
        new Notification(
          {
            title: n.title,
            ...(n.detail === null ? {} : { detail: n.detail }),
            ...(n.details === null ? {} : { details: n.details }),
            category: n.category,
            priority: 'low',
          },
          this.removeOne,
          { time: n.time, read: n.read },
        ),
    );
    if (earlier.length) this.all.update((all) => [...all, ...earlier].slice(0, MAX_NOTIFICATIONS));
    this.loaded.set(true);
  }
}

const CATEGORIES: readonly NotificationCategory[] = ['info', 'success', 'warning', 'error'];

/** The stored notifications that are well formed, newest first. */
function readHistory(stored: unknown): StoredNotification[] {
  if (!Array.isArray(stored)) return [];
  return stored.flatMap((value: unknown): StoredNotification[] => {
    if (typeof value !== 'object' || value === null) return [];
    const n = value as Record<string, unknown>;
    const title = readMessage(n['title']);
    const detail = n['detail'] === null ? null : readMessage(n['detail']);
    const details = n['details'];
    const category = CATEGORIES.find((c) => c === n['category']);
    const time = n['time'];
    if (title === null || (detail === null && n['detail'] !== null) || !category) return [];
    if (typeof time !== 'number' || typeof n['read'] !== 'boolean') return [];
    if (details !== null && typeof details !== 'string') return [];
    return [{ title, detail, details, category, time, read: n['read'] }];
  });
}

/** A stored message reference, or `null` when it is not one. */
function readMessage(value: unknown): MessageRef | null {
  if (typeof value === 'string') return value;
  const message = value as Partial<LocalizedMessage> | null;
  return typeof message === 'object' &&
    message?.kind === 'message' &&
    typeof message.key === 'string'
    ? (message as LocalizedMessage)
    : null;
}
