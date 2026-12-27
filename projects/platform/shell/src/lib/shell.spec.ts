import { Dialog } from '@angular/cdk/dialog';
import { Component, ErrorHandler } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActionService, CallbackKeys, GlobalActionMap } from '@meridian/actions';
import {
  defineModule,
  LifecycleManager,
  LogService,
  MemoryStorage,
  memoryStorage,
  MeridianPlatform,
  ModuleDescriptor,
  StatusDisplayer,
  StorageService,
} from '@meridian/core';
import { IconService, ThemeService, uiModule } from '@meridian/ui';
import { MeridianBootstrapOptions, provideMeridianShell, shellModules } from './bootstrap';
import { MainWindow } from './components/main-window';
import { Splash } from './components/splash';
import { MeridianErrorHandler } from './error-handler';
import { ShellUi } from './shell-ui';
import { ShellStartup } from './startup';
import { ToolbarsService } from './toolbars';

async function boot(options: MeridianBootstrapOptions = {}, start = true) {
  TestBed.configureTestingModule({
    providers: [
      provideMeridianShell({
        storage: memoryStorage(),
        unloadGuard: false,
        logSinks: [],
        logLevel: 'debug',
        keybindings: { isMac: false },
        ...options,
      }),
    ],
  });
  const startup = TestBed.inject(ShellStartup);
  const report = start ? await startup.start() : null;
  return { startup, report, actions: TestBed.inject(ActionService) };
}

async function renderMainWindow(): Promise<{
  fixture: ComponentFixture<MainWindow>;
  host: HTMLElement;
}> {
  const fixture = TestBed.createComponent(MainWindow);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  document.body.appendChild(host);
  return { fixture, host };
}

/** A row's visible text: its non-empty cells, space-separated. */
function rowText(row: Element): string {
  return [...row.querySelectorAll('span')]
    .map((s) => s.textContent.trim())
    .filter(Boolean)
    .join(' ');
}

function element(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new Error(`No element matches ${selector}`);
  return found;
}

afterEach(() => {
  document.body.querySelectorAll('mp-main-window').forEach((el) => {
    el.remove();
  });
  TestBed.inject(Dialog).closeAll();
});

describe('provideMeridianShell and startup', () => {
  it('starts without saved settings, and says so, when storage is unavailable', async () => {
    class UnavailableStorage extends MemoryStorage {
      override get unavailable(): string {
        return 'IndexedDB did not answer.';
      }
    }
    const { report } = await boot({ storage: new UnavailableStorage() });
    expect(report).not.toBeNull();
    expect(TestBed.inject(StatusDisplayer).text()).toContain('Settings could not be loaded');
    expect(
      TestBed.inject(LogService)
        .records()
        .some((r) => r.message.includes('IndexedDB did not answer.')),
    ).toBe(true);
  });

  it('installs the shell modules plus the application modules, brands the window and starts', async () => {
    const app = defineModule({ id: 'acme.app', displayName: 'App', version: '1.0.0' });
    const { report, startup } = await boot({
      modules: [app],
      branding: { applicationName: 'Acme Studio' },
    });

    expect(report?.enabled).toEqual([...shellModules.map((m) => m.id), 'acme.app']);
    expect(report?.diagnostics).toEqual([]);
    expect(startup.state()).toBe('ready');
    expect(TestBed.inject(Title).getTitle()).toBe('Acme Studio');
  });

  it('adds the developer tools in debug mode only', async () => {
    const { report } = await boot({ debug: true });
    expect(report?.enabled).toContain('meridian.windows.debug');
    TestBed.resetTestingModule();
    const plain = await boot();
    expect(plain.report?.enabled).not.toContain('meridian.windows.debug');
  });

  it('lets an application module replace a shell module with the same id', async () => {
    const replacement: ModuleDescriptor = { ...uiModule, displayName: 'Custom UI' };
    await boot({ modules: [replacement] });
    expect(TestBed.inject(MeridianPlatform).modules.descriptor('meridian.ui')?.displayName).toBe(
      'Custom UI',
    );
  });

  it('applies branding messages over every module', async () => {
    await boot({
      branding: {
        applicationName: 'Acme',
        messages: { en: { 'meridian.shell.exit': 'Quit Acme' } },
      },
    });
    expect(
      TestBed.inject(ActionService)
        .state(TestBed.inject(ActionService).find('meridian.shell.exit')?.action ?? fail())
        .displayName(),
    ).toBe('Quit Acme');
  });

  it('shows the splash while starting, then the workbench, and calls onShowing once rendered', async () => {
    const onShowing = vi.fn();
    const { startup } = await boot(
      { modules: [defineModule({ id: 'a', displayName: 'a', version: '1.0.0', onShowing })] },
      false,
    );
    const { fixture, host } = await renderMainWindow();
    expect(host.querySelector('mp-splash [role="progressbar"]')?.getAttribute('aria-label')).toBe(
      'Starting Meridian',
    );

    await startup.start();
    await fixture.whenStable();
    expect(host.querySelector('mp-splash')).toBeNull();
    expect(host.querySelector('mp-menubar')).not.toBeNull();
    expect(host.querySelector('main mp-workspace')?.textContent).toContain(
      'No documents are open.',
    );
    expect(onShowing).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(MeridianPlatform).showing()).toBe(true);
  });

  it('shows why startup failed', async () => {
    const { startup } = await boot({}, false);
    vi.spyOn(TestBed.inject(MeridianPlatform), 'start').mockRejectedValue(
      new Error('storage is broken'),
    );
    const { fixture, host } = await renderMainWindow();
    expect(await startup.start()).toBeNull();
    await fixture.whenStable();
    expect(startup.state()).toBe('failed');
    expect(element(host, '[role="alert"]').textContent).toContain('storage is broken');
  });

  it('reports splash progress', async () => {
    const { startup } = await boot({}, false);
    const { fixture, host } = await renderMainWindow();
    const started = startup.start();
    await fixture.whenStable();
    await started;
    expect(startup.progress()?.phase).toBe('done');
    expect(host.querySelector('mp-splash')).toBeNull();
  });
});

describe('MainWindow', () => {
  it('renders the menu bar from the Menu folder, hiding empty menus', async () => {
    await boot();
    const { host } = await renderMainWindow();
    const menus = [...host.querySelectorAll('mp-menubar [data-menu]')].map((b) =>
      b.textContent.trim(),
    );
    expect(menus).toEqual(['File', 'Edit', 'View', 'Window', 'Help']);
    expect(host.querySelector('mp-menubar .mp-mnemonic')?.textContent).toBe('F');
  });

  it('opens a menu with Alt plus its mnemonic, focuses the bar with F10, and leaves other keys to the bindings', async () => {
    await boot();
    const { fixture, host } = await renderMainWindow();
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'e',
        code: 'KeyE',
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await fixture.whenStable();
    expect(element(host, '[data-menu="Edit"]').getAttribute('aria-expanded')).toBe('true');
    expect(
      document.querySelector('.cdk-overlay-container [role="menu"][aria-label="Edit"]')
        ?.textContent,
    ).toContain('Undo');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'F10', code: 'F10', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(element(host, '[data-menu="File"]'));

    const unknownMnemonic = new KeyboardEvent('keydown', {
      key: 'z',
      code: 'KeyZ',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(unknownMnemonic);
    expect(unknownMnemonic.defaultPrevented).toBe(false);
    const altDigit = new KeyboardEvent('keydown', {
      key: '1',
      code: 'Digit1',
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(altDigit);
    expect(altDigit.defaultPrevented).toBe(false);
  });

  it('routes key bindings: Ctrl+I focuses Quick Search', async () => {
    await boot();
    const { fixture, host } = await renderMainWindow();
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'i',
        code: 'KeyI',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await fixture.whenStable();
    expect(document.activeElement).toBe(element(host, 'mp-quick-search input'));

    // The focus moves at once, before change detection, so keys typed next reach the box.
    (document.activeElement as HTMLElement).blur();
    TestBed.inject(ShellUi).focusQuickSearch();
    expect(document.activeElement).toBe(element(host, 'mp-quick-search input'));
  });

  it('ignores keys until started', async () => {
    await boot({}, false);
    await renderMainWindow();
    const event = new KeyboardEvent('keydown', {
      key: 'i',
      code: 'KeyI',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('renders the toolbars, and the toolbar context menu hides, shows and resets them', async () => {
    await boot();
    const { fixture, host } = await renderMainWindow();
    const toolbars = () =>
      [...host.querySelectorAll('mp-action-toolbar')].map((t) => t.getAttribute('data-toolbar'));
    expect(toolbars()).toEqual(['File', 'Edit']);
    expect(
      host.querySelector('[data-toolbar="Edit"] [role="toolbar"]')?.getAttribute('aria-label'),
    ).toBe('Edit');

    element(host, '.toolbars').dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    const items = () => [...document.querySelectorAll<HTMLElement>('.mp-context-menu button')];
    expect(items().map((b) => b.textContent.trim())).toEqual(['File', 'Edit', 'Reset Toolbars']);
    expect(items()[1]?.getAttribute('aria-checked')).toBe('true');
    items()[1]?.click();
    await fixture.whenStable();
    expect(toolbars()).toEqual(['File']);

    TestBed.inject(ToolbarsService).setVisible('Edit', true);
    await fixture.whenStable();
    expect(toolbars()).toEqual(['File', 'Edit']);
    TestBed.inject(ToolbarsService).setVisible('File', false);
    TestBed.inject(ToolbarsService).reset();
    await fixture.whenStable();
    expect(toolbars()).toEqual(['File', 'Edit']);
  });

  it('shows status text and contributed status bar widgets', async () => {
    @Component({ selector: 'mp-test-clock', template: '12:00' })
    class Clock {}
    await boot({
      modules: [
        defineModule({
          id: 'clock',
          displayName: 'clock',
          version: '1.0.0',
          layer: { 'StatusBar/Right': [{ id: 'clock', instance: () => Promise.resolve(Clock) }] },
        }),
      ],
    });
    const { fixture, host } = await renderMainWindow();
    TestBed.inject(StatusDisplayer).setText('Saved 3 customers', { clearAfterMs: 0 });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(host.querySelector('mp-test-clock')?.textContent).toBe('12:00');
    });
    expect(element(host, 'mp-status-bar [role="status"]').textContent).toBe('Saved 3 customers');
  });
});

describe('Quick Search box', () => {
  it('searches as you type, navigates with the arrow keys and runs the chosen result', async () => {
    await boot();
    const { fixture, host } = await renderMainWindow();
    const input = element(host, 'mp-quick-search input') as HTMLInputElement;
    expect(input.placeholder).toBe('Search (Ctrl+I)');
    input.focus();
    input.value = 'command pal';
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(document.querySelector('#mp-quick-search-results [role="option"]')).not.toBeNull();
    });
    expect(input.getAttribute('aria-expanded')).toBe('true');
    const options = [...document.querySelectorAll('#mp-quick-search-results [role="option"]')];
    expect(options[0]?.textContent).toContain('Command Palette');
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0]?.id);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    expect(TestBed.inject(ShellUi).isCommandPaletteOpen).toBe(true);
    expect(input.value).toBe('');
  });

  it('clears with Escape, then gives up the focus, and reports no results', async () => {
    await boot();
    const { fixture, host } = await renderMainWindow();
    const input = element(host, 'mp-quick-search input') as HTMLInputElement;
    input.focus();
    input.value = 'zzzzqqq';
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(document.querySelector('#mp-quick-search-results')?.textContent).toContain(
        'No results',
      );
    });
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(input.value).toBe('');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.activeElement).not.toBe(input);
  });

  it('runs a result clicked with the mouse', async () => {
    await boot();
    const { fixture, host } = await renderMainWindow();
    const input = element(host, 'mp-quick-search input') as HTMLInputElement;
    input.focus();
    input.value = 'keyboard shortcuts';
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(document.querySelector('#mp-quick-search-results [role="option"]')).not.toBeNull();
    });
    element(document, '#mp-quick-search-results [role="option"]').click();
    expect(TestBed.inject(ShellUi).isCommandPaletteOpen).toBe(true);
  });
});

describe('command palette', () => {
  async function openPalette(mode: 'actions' | 'shortcuts') {
    await boot();
    const { fixture } = await renderMainWindow();
    TestBed.inject(ShellUi).openCommandPalette(mode);
    await fixture.whenStable();
    const palette = element(document, 'mp-command-palette');
    const input = element(palette, 'input') as HTMLInputElement;
    const rows = () => [...palette.querySelectorAll<HTMLElement>('[role="option"]')];
    const type = async (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(palette.querySelector('.empty')?.textContent ?? '').not.toContain('Searching');
      });
    };
    return { fixture, palette, input, rows, type };
  }

  it('lists enabled actions alphabetically, filters as you type and runs the chosen one', async () => {
    const { input, rows, type, fixture } = await openPalette('actions');
    await type('');
    const titles = rows().map((r) => r.textContent.trim());
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
    expect(titles.some((t) => t.startsWith('Exit'))).toBe(true);
    expect(titles.some((t) => t.startsWith('Copy'))).toBe(false);

    await type('quick search');
    expect(rows()[0]?.textContent).toContain('Quick Search');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    expect(document.querySelector('mp-command-palette')).toBeNull();
    expect(TestBed.inject(ShellUi).isCommandPaletteOpen).toBe(false);
  });

  it('shows a message when nothing matches', async () => {
    const { palette, type, input } = await openPalette('actions');
    await type('qqqqzzzz');
    expect(palette.textContent).toContain('No matching commands');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  });

  it('lists key bindings in shortcuts mode, filterable by name or keys', async () => {
    const { rows, type, palette } = await openPalette('shortcuts');
    expect(element(palette, 'input').getAttribute('aria-label')).toBe('Keyboard shortcuts');
    const all = rows().map(rowText);
    expect(all).toContain('Keyboard Shortcuts Ctrl+K Ctrl+S');
    expect(all).toContain('Redo Ctrl+Y');
    expect(all).toContain('Redo Ctrl+Shift+Z');
    await type('ctrl+q');
    expect(rows().map(rowText)).toEqual(['Exit Ctrl+Q']);
    rows()[0]?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
  });

  it('runs a row clicked with the mouse, replacing an open palette', async () => {
    const { type, fixture } = await openPalette('actions');
    TestBed.inject(ShellUi).openCommandPalette('actions');
    const rows = () => [
      ...document.querySelectorAll<HTMLElement>('mp-command-palette [role="option"]'),
    ];
    await fixture.whenStable();
    expect(document.querySelectorAll('mp-command-palette')).toHaveLength(1);
    await type('');
    const exit = vi.spyOn(TestBed.inject(LifecycleManager), 'exit').mockResolvedValue(false);
    const row = [
      ...document.querySelectorAll<HTMLElement>('mp-command-palette [role="option"]'),
    ].find((r) => r.textContent.includes('Exit'));
    row?.click();
    await Promise.resolve();
    expect(exit).toHaveBeenCalled();
    expect(rows()).toHaveLength(0);
    expect(document.querySelector('mp-command-palette')).toBeNull();
  });
});

describe('shell actions', () => {
  it('Exit asks the lifecycle manager', async () => {
    const { actions } = await boot();
    const exit = vi.spyOn(TestBed.inject(LifecycleManager), 'exit').mockResolvedValue(true);
    expect(await actions.perform('meridian.shell.exit')).toBe(true);
    expect(exit).toHaveBeenCalled();
  });

  it('Keyboard Shortcuts opens the palette in shortcuts mode, and Reset Toolbars resets them', async () => {
    const { actions } = await boot();
    const ui = TestBed.inject(ShellUi);
    const open = vi.spyOn(ui, 'openCommandPalette');
    await actions.perform('meridian.shell.keyboardShortcuts');
    expect(open).toHaveBeenCalledWith('shortcuts');

    const toolbars = TestBed.inject(ToolbarsService);
    toolbars.setVisible('Edit', false);
    await actions.perform('meridian.shell.resetToolbars');
    expect(toolbars.toolbars().every((t) => t.visible)).toBe(true);
  });

  it('View › Toolbars is a dynamic submenu of toolbar checkboxes', async () => {
    await boot();
    const { fixture, host } = await renderMainWindow();
    element(host, '[data-menu="View"]').click();
    await fixture.whenStable();
    const toolbarsItem = [
      ...document.querySelectorAll<HTMLElement>(
        '.cdk-overlay-container [role="menu"][aria-label="View"] button',
      ),
    ].find((b) => b.textContent.includes('Toolbars'));
    toolbarsItem?.click();
    await fixture.whenStable();
    const submenu = element(
      document,
      '.cdk-overlay-container [role="menu"][aria-label="Toolbars"]',
    );
    expect([...submenu.querySelectorAll('button')].map((b) => b.textContent.trim())).toEqual([
      'File',
      'Edit',
      'Reset Toolbars',
    ]);
  });

  it('the global action map can handle callback keys application-wide', async () => {
    const { actions } = await boot();
    const save = vi.fn();
    TestBed.inject(GlobalActionMap).set(CallbackKeys.saveAll, { perform: save });
    expect(await actions.perform('meridian.saveAll')).toBe(true);
    expect(save).toHaveBeenCalled();
  });
});

describe('branding and the Phase 7 shell actions', () => {
  async function until<T>(fixture: ComponentFixture<unknown>, find: () => T | null | undefined) {
    for (let i = 0; i < 30; i++) {
      const found = find();
      if (found) return found;
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
    }
    throw new Error('Never appeared.');
  }

  it('applies the branding: icons, favicon, tokens, splash and About', async () => {
    await boot({
      branding: {
        applicationName: 'Acme Studio',
        version: '2.1',
        tagline: 'Everything Acme',
        favicon: 'data:image/png;base64,AAAA',
        splashImage: 'data:image/png;base64,BBBB',
        icons: { bell: { paths: ['M1 1h2'] }, acme: { paths: ['M0 0h1'] } },
        tokens: { light: { 'color-accent': '#7b3fb3' } },
      },
    });
    expect(TestBed.inject(Title).getTitle()).toBe('Acme Studio');
    expect(document.head.querySelector<HTMLLinkElement>('link[rel~="icon"]')?.href).toContain(
      'AAAA',
    );
    expect(TestBed.inject(ThemeService).brandTokens().light).toEqual({ 'color-accent': '#7b3fb3' });
    const icons = TestBed.inject(IconService);
    expect(icons.resolve('bell').paths).toEqual(['M1 1h2']);
    expect(icons.resolve('acme').paths).toEqual(['M0 0h1']);

    const splash = TestBed.createComponent(Splash);
    await splash.whenStable();
    const host = splash.nativeElement as HTMLElement;
    expect(host.querySelector('img')?.getAttribute('src')).toContain('BBBB');
    expect(host.textContent).toContain('Everything Acme · 2.1');

    const { fixture } = await renderMainWindow();
    void TestBed.inject(ActionService).perform('meridian.shell.about');
    const about = await until(fixture, () => {
      const frame = document.querySelector('mp-dialog-frame');
      return frame?.textContent.includes('About') ? frame : null;
    });
    expect(about.textContent).toContain('About Acme Studio');
    expect(about.textContent).toContain('Acme Studio 2.1');
    expect(about.textContent).toContain('Built on Meridian Platform.');
  });

  it('sets the name beside the image, if the branding has it in two parts', async () => {
    await boot({
      branding: {
        applicationName: 'Acme Studio',
        version: '2.1',
        splashImage: 'data:image/png;base64,BBBB',
        wordmark: { title: 'Acme', subtitle: 'Studio' },
      },
    });
    const splash = TestBed.createComponent(Splash);
    await splash.whenStable();
    const host = splash.nativeElement as HTMLElement;
    expect(host.querySelector('.lockup img')?.getAttribute('src')).toContain('BBBB');
    expect(host.querySelector('.title')?.textContent).toBe('Acme');
    expect(host.querySelector('.subtitle')?.textContent).toBe('Studio');
    expect(host.querySelector('.name')).toBeNull();
    expect(host.querySelector('.detail')?.textContent).toMatch(/\d+%$/);
  });

  it('Customize Toolbars hides, shows and reorders toolbar buttons', async () => {
    await boot();
    const toolbars = TestBed.inject(ToolbarsService);
    const ids = () =>
      toolbars.items('Toolbars/Edit').map((i) => `${i.id}${i.visible ? '' : ' (hidden)'}`);
    const before = ids();
    expect(before.length).toBeGreaterThan(2);
    const { fixture } = await renderMainWindow();
    void TestBed.inject(ActionService).perform('meridian.shell.customizeToolbars');
    const customizer = await until(fixture, () => document.querySelector('mp-toolbar-customizer'));
    const [first, second] = toolbars.items('Toolbars/Edit');
    if (!first || !second) throw new Error('missing items');
    element(customizer, `button[aria-label="Move ${second.label} up"]`).click();
    await fixture.whenStable();
    expect(toolbars.items('Toolbars/Edit')[0]?.id).toBe(second.id);
    toolbars.moveItem('Toolbars/Edit', 'missing', 1);
    toolbars.moveItem('Toolbars/Edit', second.id, -1);
    const checkbox = [...customizer.querySelectorAll<HTMLInputElement>('li input')].find((i) =>
      i.parentElement?.textContent.includes(first.label),
    );
    checkbox?.click();
    await fixture.whenStable();
    expect(ids()).toContain(`${first.id} (hidden)`);
    expect(toolbars.items('Toolbars/Edit').find((i) => i.id === first.id)?.label).toBe(first.label);
    toolbars.setItemVisible('Toolbars/Edit', first.id, true);
    expect(ids()).not.toContain(`${first.id} (hidden)`);
    const editToggle = [...customizer.querySelectorAll<HTMLInputElement>('legend input')][1];
    editToggle?.click();
    await fixture.whenStable();
    expect(toolbars.toolbars().find((t) => t.id === 'Edit')?.visible).toBe(false);
    [...customizer.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Reset Toolbars')
      ?.click();
    await fixture.whenStable();
    expect(ids()).toEqual(before);
  });
});

describe('MeridianErrorHandler', () => {
  it('logs unexpected errors and announces them in the status bar', async () => {
    await boot();
    const handler = TestBed.inject(ErrorHandler);
    expect(handler).toBeInstanceOf(MeridianErrorHandler);
    handler.handleError(new Error('boom'));
    handler.handleError('plain failure');
    const errors = TestBed.inject(LogService)
      .records()
      .filter((r) => r.source === 'meridian.errors');
    expect(errors.map((r) => r.data[0])).toEqual([new Error('boom'), 'plain failure']);
    expect(TestBed.inject(StatusDisplayer).text()).toBe('Unexpected exception: plain failure');
  });

  it('falls back to the console when reporting itself fails', async () => {
    await boot();
    const handler = TestBed.inject(ErrorHandler);
    vi.spyOn(TestBed.inject(LogService), 'forSource').mockImplementation(() => {
      throw new Error('logger broken');
    });
    const console = vi.spyOn(globalThis.console, 'error').mockImplementation(() => undefined);
    handler.handleError(new Error('boom'));
    expect(console).toHaveBeenCalledWith(new Error('boom'), new Error('logger broken'));
    console.mockRestore();
  });

  it('is the application error handler and uses the given storage', async () => {
    const storage = memoryStorage();
    await boot({ storage });
    expect(TestBed.inject(StorageService)).toBe(storage);
  });
});

function fail(): never {
  throw new Error('expected a registered action');
}
