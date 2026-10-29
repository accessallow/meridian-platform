import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createTestPlatform } from '@meridian/testing';
import { I18nService } from './i18n-service';
import { isLocalizedMessage, msg } from './message';
import { MessagePipe } from './message-pipe';

async function i18n(locale?: string) {
  const test = await createTestPlatform(locale ? { locale } : {});
  return { service: test.i18n, log: test.log };
}

describe('msg', () => {
  it('creates plain-data message references', () => {
    expect(msg('a.key')).toEqual({ kind: 'message', key: 'a.key' });
    expect(msg('a.key', { n: 1 }, 'Fallback')).toEqual({
      kind: 'message',
      key: 'a.key',
      params: { n: 1 },
      fallback: 'Fallback',
    });
    expect(isLocalizedMessage(msg('a'))).toBe(true);
    expect(isLocalizedMessage('literal')).toBe(false);
  });
});

describe('I18nService', () => {
  it('formats literal strings as they are', async () => {
    const { service } = await i18n();
    expect(service.format('Plain {text}')).toBe('Plain {text}');
  });

  it('formats messages from module bundles, with params', async () => {
    const { service } = await i18n();
    await service.addMessages('crm', {
      en: () => ({ 'crm.orders': '{n, plural, one {# order} other {# orders}}' }),
    });
    expect(service.format(msg('crm.orders', { n: 1 }))).toBe('1 order');
    expect(service.format(msg('crm.orders', { n: 1 }), { n: 5 })).toBe('5 orders');
    expect(service.has('crm.orders')).toBe(true);
    expect(service.has('crm.nope')).toBe(false);
  });

  it('shows the fallback or the key for missing messages, warning once', async () => {
    const { service, log } = await i18n();
    expect(service.format(msg('missing.key'))).toBe('missing.key');
    expect(service.format(msg('missing.key', undefined, 'Shown instead'))).toBe('Shown instead');
    const warnings = log.records().filter((r) => r.message.startsWith('Missing message'));
    expect(warnings.map((r) => r.message)).toEqual([
      'Missing message "missing.key" for locale "en".',
    ]);
  });

  it('switches locale at runtime, loading bundles lazily, and live texts follow', async () => {
    const { service } = await i18n();
    const loadGerman = vi.fn(() => Promise.resolve({ default: { 'app.hello': 'Hallo {name}' } }));
    await service.addMessages('app', {
      en: () => ({ 'app.hello': 'Hello {name}', 'app.only-en': 'English only' }),
      de: loadGerman,
    });
    const name = signal('Ada');
    const hello = service.text(msg('app.hello', { name }));

    expect(hello()).toBe('Hello Ada');
    expect(loadGerman).not.toHaveBeenCalled();

    await service.setLocale('de-CH');
    expect(service.locale()).toBe('de-CH');
    expect(hello()).toBe('Hallo Ada');
    expect(service.format(msg('app.only-en'))).toBe('English only');

    name.set('Bo');
    expect(hello()).toBe('Hallo Bo');

    await service.setLocale('de');
    expect(loadGerman).toHaveBeenCalledTimes(1);
    expect(service.availableLocales()).toEqual(['de', 'en']);
  });

  it('lets the module enabled later win, warning about conflicts, and overrides win over all', async () => {
    const { service, log } = await i18n();
    await service.addMessages('platform', {
      en: () => ({ 'app.name': 'NetBeans', 'app.other': 'x' }),
    });
    await service.addMessages('plugin', { en: () => ({ 'app.name': 'Plugin' }) });
    expect(service.format(msg('app.name'))).toBe('Plugin');
    expect(
      log
        .records()
        .some(
          (r) => r.message === '"plugin" redefines 1 "en" message key(s) of "platform": app.name.',
        ),
    ).toBe(true);

    service.setOverrides({ en: { 'app.name': 'Acme Studio' } });
    expect(service.format(msg('app.name'))).toBe('Acme Studio');
    expect(service.availableLocales()).toEqual(['en']);

    service.removeMessages('plugin');
    service.setOverrides({});
    expect(service.format(msg('app.name'))).toBe('NetBeans');
  });

  it('starts in the configured locale and loads only what that locale needs', async () => {
    const { service } = await i18n('fr');
    const loadEn = vi.fn(() => ({ 'x.a': 'A' }));
    const loadFr = vi.fn(() => ({ 'x.a': 'À' }));
    const loadDe = vi.fn(() => ({ 'x.a': 'Ä' }));
    await service.addMessages('x', { en: loadEn, fr: loadFr, de: loadDe });
    expect(service.format(msg('x.a'))).toBe('À');
    expect(loadDe).not.toHaveBeenCalled();
    expect(loadEn).toHaveBeenCalled();
  });

  it('logs bundles that fail to load and messages that fail to format', async () => {
    const { service, log } = await i18n();
    await service.addMessages('bad', {
      en: () => ({ 'bad.pattern': '{n, plural, one {x}}' }),
      de: () => Promise.reject(new Error('404')),
    });
    expect(service.format(msg('bad.pattern', { n: 1 }))).toBe('{n, plural, one {x}}');
    await service.setLocale('de');
    const errors = log
      .records()
      .filter((r) => r.level === 'error')
      .map((r) => r.message);
    expect(errors).toEqual([
      'Cannot format message "bad.pattern".',
      'Cannot load "de" messages of "bad".',
    ]);
  });
});

@Component({
  imports: [MessagePipe],
  template: `<span>{{ title | mpMessage }}</span
    >|<em>{{ count | mpMessage: { n: 2 } }}</em>`,
})
class MessageHost {
  readonly title = msg('app.title');
  readonly count = msg('app.count');
}

describe('MessagePipe', () => {
  it('renders messages and re-renders when the locale changes', async () => {
    const test = await createTestPlatform();
    const service = test.inject(I18nService);
    await service.addMessages('app', {
      en: () => ({ 'app.title': 'Customers', 'app.count': '{n} items' }),
      de: () => ({ 'app.title': 'Kunden', 'app.count': '{n} Einträge' }),
    });
    const fixture = TestBed.createComponent(MessageHost);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toBe('Customers|2 items');

    await service.setLocale('de');
    await fixture.whenStable();
    expect(host.textContent).toBe('Kunden|2 Einträge');
  });
});
