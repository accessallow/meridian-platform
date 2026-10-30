import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActionService,
  actionsModule,
  KeybindingService,
  provideMeridianActions,
  QuickSearchService,
} from '@meridian/actions';
import {
  ContributionRegistry,
  coreModule,
  defineModule,
  I18nService,
  PreferencesService,
} from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { createTestPlatform, TestPlatform } from '@meridian/testing';
import { ThemeService, uiModule } from '@meridian/ui';
import { provideMeridianWindows, windowsModule } from '@meridian/windows';
import { optionsAction, optionsModule } from './options-module';
import { isOptionsPanel, OptionsPanel, registerOptionsPanels } from './options-registry';
import { OptionsService } from './options-service';

@Component({
  selector: 'mp-test-options',
  template: `<input aria-label="Value" [value]="value()" (input)="set($event)" />`,
})
class TestPanel implements OptionsPanel {
  static applied: string[] = [];
  static failNext = false;
  readonly value = signal('');
  readonly saved = signal('start');

  load(): void {
    this.value.set(this.saved());
  }
  isChanged(): boolean {
    return this.value() !== this.saved();
  }
  isValid(): boolean {
    return this.value() !== 'bad';
  }
  apply(): void {
    if (TestPanel.failNext) {
      TestPanel.failNext = false;
      throw new Error('Could not apply.');
    }
    this.saved.set(this.value());
    TestPanel.applied.push(this.saved());
  }
  cancel(): void {
    this.value.set(this.saved());
  }
  set(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
  }
}

@Component({ selector: 'mp-test-not-panel', template: 'Not a panel' })
class NotAPanel {}

const testModule = defineModule({
  id: 'test.options',
  displayName: 'Test options',
  version: '1.0.0',
  dependencies: { 'meridian.options': '^0.1.0' },
  layer: registerOptionsPanels(
    {
      id: 'extra',
      category: 'general',
      displayName: 'Extra',
      keywords: ['zebra'],
      position: 500,
      component: () => TestPanel,
    },
    {
      id: 'broken',
      category: 'general',
      displayName: 'Broken',
      position: 600,
      component: () => NotAPanel,
    },
  ),
});

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  TestBed.tick();
}

async function until<T>(find: () => T | null | undefined): Promise<T> {
  for (let i = 0; i < 40; i++) {
    const found = find();
    if (found) return found;
    await settle();
  }
  throw new Error('Never appeared.');
}

/** The element matching `selector`, as an input or button. */
function input(root: ParentNode, selector: string): HTMLInputElement {
  const found = root.querySelector<HTMLInputElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
}

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('Missing value');
  return value;
}

const dialog = () => document.querySelector<HTMLElement>('mp-options-dialog');
const button = (label: string) => {
  const found = [...(dialog()?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
    (b) => b.textContent.trim() === label,
  );
  if (!found) throw new Error(`No button ${label}`);
  return found;
};
const tab = (name: string) =>
  [...(dialog()?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])].find(
    (t) => t.textContent.trim() === name,
  );

describe('options', () => {
  let test: TestPlatform;
  let service: OptionsService;

  beforeEach(async () => {
    TestPanel.applied = [];
    test = await createTestPlatform({
      modules: [
        coreModule,
        uiModule,
        actionsModule,
        windowsModule,
        dialogsModule,
        optionsModule,
        testModule,
      ],
      providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
    });
    service = test.inject(OptionsService);
  });

  afterEach(async () => {
    const open = dialog();
    if (open) {
      open.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await settle();
    }
  });

  it('lists categories and panels and searches their keywords', () => {
    expect(service.categories().map((c) => [c.id, c.panels.map((p) => p.id)])).toEqual([
      ['general', ['general', 'extra', 'broken']],
      ['appearance', ['theme']],
      ['keymap', ['keymap']],
    ]);
    expect(service.search('zebra').map((p) => p.path)).toEqual(['general/extra']);
    expect(service.search('DARK theme').map((p) => p.path)).toEqual(['appearance/theme']);
    expect(service.search('')).toHaveLength(5);
    expect(isOptionsPanel(null)).toBe(false);
  });

  it('runs the Apply, OK and Cancel transaction over the panels shown', async () => {
    expect(service.isOpen()).toBe(false);
    await test.inject(ActionService).perform(optionsAction);
    await until(() => tab('General'));
    expect(service.isOpen()).toBe(true);
    expect(dialog()?.getAttribute('role')).toBeNull();
    expect(tab('General')?.getAttribute('aria-selected')).toBe('true');
    tab('Extra')?.click();
    const input = await until(() =>
      dialog()?.querySelector<HTMLInputElement>('mp-test-options input'),
    );
    await settle();
    expect(input.value).toBe('start');
    expect(button('Apply').disabled).toBe(true);
    input.value = 'bad';
    input.dispatchEvent(new Event('input'));
    await settle();
    expect(button('OK').disabled).toBe(true);
    input.value = 'one';
    input.dispatchEvent(new Event('input'));
    await settle();
    TestPanel.failNext = true;
    button('Apply').click();
    await until(() => (dialog()?.textContent.includes('Could not apply.') ? true : null));
    button('Apply').click();
    await settle();
    expect(TestPanel.applied).toEqual(['one']);
    expect(button('Apply').disabled).toBe(true);
    input.value = 'two';
    input.dispatchEvent(new Event('input'));
    await settle();
    button('Cancel').click();
    await settle();
    expect(dialog()).toBeNull();
    expect(TestPanel.applied).toEqual(['one']);
    expect(service.isOpen()).toBe(false);
    expect(test.log.records().some((r) => r.message.includes('does not implement'))).toBe(false);
  });

  it('opens at a panel, filters by search and moves between categories with the keyboard', async () => {
    await service.show('appearance/theme');
    await until(() => dialog()?.querySelector('mp-appearance-options'));
    const categories = [...(dialog()?.querySelectorAll<HTMLElement>('.category') ?? [])];
    expect(
      categories.find((c) => c.getAttribute('aria-selected') === 'true')?.textContent,
    ).toContain('Appearance');
    categories[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await until(() => dialog()?.querySelector('mp-keymap-options'));
    categories[2]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    categories[2]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    await settle();
    const search = dialog()?.querySelector<HTMLInputElement>('input[type="search"]');
    if (!search) throw new Error('No search');
    search.value = 'zebra';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(
      [...(dialog()?.querySelectorAll('.category') ?? [])].map((c) => c.textContent.trim()),
    ).toEqual(['General']);
    search.value = 'nothing at all';
    search.dispatchEvent(new Event('input'));
    await settle();
    expect(dialog()?.textContent).toContain('No options match "nothing at all".');
    tab('Broken');
    await service.show('general/broken');
    await settle();
    await until(() =>
      test.log.records().some((r) => r.message.includes('does not implement')) ? true : null,
    );
  });

  it('edits the appearance', async () => {
    const theme = test.inject(ThemeService);
    await service.show('appearance');
    const panel = await until(() => dialog()?.querySelector('mp-appearance-options'));
    await settle();
    input(panel, 'input[value="dark"]').click();
    input(panel, 'input[value="comfortable"]').click();
    const size = panel.querySelector<HTMLInputElement>('#mp-font-size');
    if (!size) throw new Error('No font size');
    size.value = '40';
    size.dispatchEvent(new Event('input'));
    await settle();
    expect(button('OK').disabled).toBe(true);
    size.value = '15';
    size.dispatchEvent(new Event('input'));
    input(panel, 'input[type="checkbox"]').click();
    await settle();
    button('OK').click();
    await until(() => (dialog() ? null : true));
    expect([theme.theme(), theme.density(), theme.fontSize(), theme.highContrast()]).toEqual([
      'dark',
      'comfortable',
      15,
      true,
    ]);
  });

  it('edits key bindings and the profile', async () => {
    const keys = test.inject(KeybindingService);
    const registry = test.inject(ContributionRegistry);
    await service.show('keymap');
    const panel = await until(() => dialog()?.querySelector('mp-keymap-options'));
    await settle();
    const field = (name: string) =>
      panel.querySelector<HTMLInputElement>(`input[aria-label="Shortcut for ${name}"]`);
    const copy = await until(() => field('Copy'));
    expect(copy.value).toBe('Ctrl+C');
    copy.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    copy.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'k',
        code: 'KeyK',
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    copy.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control', bubbles: true }));
    copy.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', ctrlKey: true, bubbles: true }),
    );
    await settle();
    expect(field('Copy')?.value).toBe('Ctrl+Shift+K');
    const cut = field('Cut');
    cut?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    const paste = field('Paste');
    paste?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true }),
    );
    await settle();
    expect(panel.textContent).toContain('Also bound to');
    const filter = panel.querySelector<HTMLInputElement>('#mp-keymap-filter');
    if (!filter) throw new Error('No filter');
    filter.value = 'paste';
    filter.dispatchEvent(new Event('input'));
    await settle();
    expect(panel.querySelectorAll('tbody tr').length).toBeLessThan(4);
    const profile = panel.querySelector<HTMLSelectElement>('#mp-keymap-profile');
    if (!profile) throw new Error('No profile');
    profile.value = 'eclipse';
    profile.dispatchEvent(new Event('change'));
    await settle();
    button('Apply').click();
    await settle();
    expect(keys.profile()).toBe('eclipse');
    expect(keys.shortcutFor('meridian.copy')).toBe('Ctrl+Shift+K');
    expect(keys.bindingsFor('meridian.cut')).toEqual([]);
    expect(registry.overlay.folder('Keymaps/eclipse').added?.length).toBe(3);

    input(must(dialog()), 'mp-keymap-options button').click();
    await settle();
    button('OK').click();
    await until(() => (dialog() ? null : true));
    expect(keys.shortcutFor('meridian.copy')).toBe('Ctrl+C');
  });

  it('records two-step shortcuts and shows overlapping ones', async () => {
    const keys = test.inject(KeybindingService);
    await service.show('keymap');
    const panel = await until(() => dialog()?.querySelector('mp-keymap-options'));
    await settle();
    const field = (name: string) =>
      must(panel.querySelector<HTMLInputElement>(`input[aria-label="Shortcut for ${name}"]`));
    const press = (target: HTMLElement, key: string, init: KeyboardEventInit = {}) => {
      const code = /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : key;
      target.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, ...init }));
    };
    const hint = () => panel.querySelector('.hint[aria-live]')?.textContent.trim() ?? '';
    await until(() => panel.querySelector('input[aria-label="Shortcut for Copy"]'));

    // A second key right after the first makes a chord.
    press(field('Copy'), 'k', { ctrlKey: true });
    await settle();
    expect(field('Copy').value).toBe('Ctrl+K');
    expect(field('Copy').classList).toContain('pending');
    expect(hint()).toContain('Ctrl+K: press a second key');
    press(field('Copy'), 's', { ctrlKey: true });
    await settle();
    expect(field('Copy').value).toBe('Ctrl+K Ctrl+S');
    expect(field('Copy').classList).not.toContain('pending');

    // Enter keeps a single key; it overlaps with the chord that starts with it.
    press(field('Cut'), 'k', { ctrlKey: true });
    press(field('Cut'), 'Enter');
    press(field('Cut'), 's', { ctrlKey: true });
    await settle();
    expect(field('Cut').value).toBe('Ctrl+S');
    press(field('Cut'), 'Enter');
    press(field('Cut'), 'k', { ctrlKey: true });
    press(field('Cut'), 'Enter');
    await settle();
    expect(field('Cut').value).toBe('Ctrl+K');
    expect(panel.textContent).toContain('Overlaps with Copy (Ctrl+K Ctrl+S)');
    expect(panel.textContent).toContain('Overlaps with Cut (Ctrl+K)');

    // After a pause, or leaving the field, the next key starts over.
    vi.useFakeTimers();
    try {
      press(field('Paste'), 'j', { ctrlKey: true });
      vi.advanceTimersByTime(2000);
      press(field('Paste'), 'l', { ctrlKey: true });
      TestBed.tick();
      expect(field('Paste').value).toBe('Ctrl+L');
      field('Paste').dispatchEvent(new FocusEvent('blur'));
      press(field('Paste'), 'm', { ctrlKey: true });
      TestBed.tick();
      expect(field('Paste').value).toBe('Ctrl+M');
    } finally {
      vi.useRealTimers();
    }

    button('Apply').click();
    await settle();
    expect(keys.bindingsFor('meridian.copy')[0]?.keys).toEqual(['Ctrl+K', 'Ctrl+S']);
    expect(keys.shortcutFor('meridian.copy')).toBe('Ctrl+K Ctrl+S');
    button('Cancel').click();
    await until(() => (dialog() ? null : true));
  });

  it('edits the general options', async () => {
    const i18n = test.inject(I18nService);
    const confirm = test
      .inject(PreferencesService)
      .forModule('meridian.explorer')
      .get('confirmDelete', true);
    await service.show('general/general');
    const panel = await until(() => dialog()?.querySelector('mp-general-options'));
    await settle();
    expect(panel.querySelector('select')?.value).toBe(i18n.locale());
    input(panel, 'input[type="checkbox"]').click();
    await settle();
    button('OK').click();
    await until(() => (dialog() ? null : true));
    expect(confirm()).toBe(false);
  });

  it('finds options panels with Quick Search', async () => {
    const results = await test
      .inject(QuickSearchService)
      .search('keymap', { providers: ['options'] });
    const item = results[0]?.items[0];
    expect(item?.title).toBe('Keymap › Keymap');
    await item?.run();
    await until(() => dialog()?.querySelector('mp-keymap-options'));
    const none = await test.inject(QuickSearchService).search('qqqq', { providers: ['options'] });
    expect(none.flatMap((g) => g.items)).toEqual([]);
  });
});
