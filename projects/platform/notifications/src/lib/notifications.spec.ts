import { TestBed } from '@angular/core/testing';
import { actionsModule, ActionService, provideMeridianActions } from '@meridian/actions';
import { coreModule, LogService } from '@meridian/core';
import { createTestPlatform, TestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { NotificationBell } from './notification-bell';
import { MAX_NOTIFICATIONS, NotificationService } from './notification-service';
import {
  ERRORS_LOG_SOURCE,
  errorNotification,
  notificationsModule,
  showNotificationsAction,
} from './notifications-module';

function el(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
}

function buttonIn(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => b.textContent.trim() === label || b.getAttribute('aria-label') === label,
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
}

describe('notifications', () => {
  let test: TestPlatform;
  let service: NotificationService;

  beforeEach(async () => {
    test = await createTestPlatform({
      modules: [coreModule, uiModule, actionsModule, notificationsModule],
      providers: [provideMeridianActions({ isMac: false })],
    });
    service = test.inject(NotificationService);
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.querySelectorAll('mp-notification-bell').forEach((e) => {
      e.remove();
    });
  });

  it('shows balloons by priority and hides normal ones after a timeout', () => {
    vi.useFakeTimers();
    const low = service.notify({ title: 'Low', priority: 'low' });
    const normal = service.notify({ title: 'Normal', timeoutMs: 1000 });
    const high = service.notify({ title: 'High', priority: 'high', category: 'warning' });
    expect(service.notifications()).toEqual([high, normal, low]);
    expect(service.balloons()).toEqual([normal, high]);
    expect(service.unread()).toBe(3);
    normal.hold();
    vi.advanceTimersByTime(2000);
    expect(normal.balloon()).toBe(true);
    normal.release();
    vi.advanceTimersByTime(999);
    expect(normal.balloon()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(normal.balloon()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(high.balloon()).toBe(true);
    high.hideBalloon();
    expect(service.balloons()).toEqual([]);
    expect(low.category).toBe('info');
  });

  it('marks notifications read when the centre opens, and removes and clears them', () => {
    const a = service.notify({ title: 'A' });
    const b = service.notify({ title: 'B' });
    service.setCentreOpen(true);
    expect(service.centreOpen()).toBe(true);
    expect(service.unread()).toBe(0);
    service.setCentreOpen(false);
    a.remove();
    expect(service.notifications()).toEqual([b]);
    service.clear();
    expect(service.notifications()).toEqual([]);
    expect(b.balloon()).toBe(false);
  });

  it('keeps a bounded history', () => {
    for (let i = 0; i <= MAX_NOTIFICATIONS; i++) service.notify({ title: `N${String(i)}` });
    expect(service.notifications()).toHaveLength(MAX_NOTIFICATIONS);
    expect(service.notifications().at(-1)?.title).toBe('N1');
    expect(service.balloons().some((n) => n.title === 'N0')).toBe(false);
  });

  it('turns uncaught errors into notifications', () => {
    const log = test.inject(LogService);
    log.forSource('somewhere').error('Not an uncaught error.');
    log.forSource(ERRORS_LOG_SOURCE).warn('A warning.');
    expect(service.notifications()).toEqual([]);
    log.forSource(ERRORS_LOG_SOURCE).error('Unexpected exception.', new TypeError('x is null'));
    const [notification] = service.notifications();
    expect(notification?.category).toBe('error');
    expect(notification?.detail).toBe('x is null');
    expect(notification?.details).toContain('TypeError');

    const record = { time: 0, level: 'error' as const, source: ERRORS_LOG_SOURCE, message: 'M' };
    expect(errorNotification({ ...record, data: ['text'] }).detail).toBe('text');
    expect(errorNotification({ ...record, data: [] })).toMatchObject({ detail: 'M' });
    expect('details' in errorNotification({ ...record, data: [] })).toBe(false);
  });

  it('opens the centre from View › Notifications', async () => {
    await test.inject(ActionService).perform(showNotificationsAction);
    expect(service.centreOpen()).toBe(true);
  });

  it('renders the bell, the centre and the balloons', async () => {
    const performed: string[] = [];
    const fixture = TestBed.createComponent(NotificationBell);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const bell = el(host, '.bell');
    expect(bell.getAttribute('aria-label')).toBe('Notifications');

    service.notify({
      title: 'Export finished',
      detail: '200 rows.',
      category: 'success',
      details: 'line 1\nline 2',
      actions: [
        { label: 'Show Output', perform: () => void performed.push('output') },
        {
          label: 'Fail',
          perform: () => {
            throw new Error('nope');
          },
        },
      ],
    });
    service.notify({ title: 'Broken', category: 'error', priority: 'high' });
    await fixture.whenStable();
    expect(bell.getAttribute('aria-label')).toBe('Notifications (2 unread)');
    expect(el(host, '.badge').getAttribute('data-count')).toBe('2');
    const balloons = [...host.querySelectorAll<HTMLElement>('.balloon')];
    expect(balloons.map((b) => b.getAttribute('role'))).toEqual(['status', 'alert']);
    const [first] = balloons;
    if (!first) throw new Error('missing balloon');
    first.dispatchEvent(new Event('mouseenter'));
    first.dispatchEvent(new Event('mouseleave'));
    first.dispatchEvent(new Event('focusin'));
    first.dispatchEvent(new Event('focusout'));
    buttonIn(first, 'Show Output').click();
    await fixture.whenStable();
    expect(performed).toEqual(['output']);
    expect(host.querySelectorAll('.balloon')).toHaveLength(1);
    buttonIn(el(host, '.balloon'), 'Dismiss').click();
    await fixture.whenStable();
    expect(host.querySelectorAll('.balloon')).toHaveLength(0);

    bell.click();
    await fixture.whenStable();
    expect(bell.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('.badge')).toBeNull();
    const centre = el(document.body, '.cdk-overlay-pane [role="dialog"]');
    expect(centre.getAttribute('aria-label')).toBe('Notifications');
    expect([...centre.querySelectorAll('li strong')].map((s) => s.textContent)).toEqual([
      'Broken',
      'Export finished',
    ]);
    expect(el(centre, 'details pre').textContent).toBe('line 1\nline 2');
    expect(el(centre, 'time').getAttribute('datetime')).toMatch(/^\d{4}-/);
    buttonIn(centre, 'Fail').click();
    await fixture.whenStable();
    expect(test.log.records().some((r) => r.message === 'A notification action failed.')).toBe(
      true,
    );
    buttonIn(centre, 'Remove "Broken"').click();
    await fixture.whenStable();
    expect(centre.querySelectorAll('li strong')).toHaveLength(1);

    // A click on the bell itself toggles; it is not an outside click.
    bell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect(service.centreOpen()).toBe(false);
    bell.click();
    await fixture.whenStable();
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect(service.centreOpen()).toBe(false);

    bell.click();
    await fixture.whenStable();
    const reopened = el(document.body, '.cdk-overlay-pane [role="dialog"]');
    buttonIn(reopened, 'Clear all').click();
    await fixture.whenStable();
    expect(reopened.textContent).toContain('No notifications.');
    reopened.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    reopened.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(service.centreOpen()).toBe(false);
    expect(document.activeElement).toBe(bell);
    fixture.destroy();
  });
});
