import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  coreModule,
  defineModule,
  LayerDefinition,
  memoryStorage,
  StatusDisplayer,
  StorageService,
} from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { defineAction, registerActions } from '../action';
import { actionsModule } from '../actions-module';
import { provideMeridianActions } from '../provide-actions';
import { KeybindingService, KeyScope } from './keybinding-service';

const performed: string[] = [];
const action = (id: string, keybinding?: string) =>
  defineAction({
    id,
    category: 'Test',
    displayName: id,
    ...(keybinding ? { keybinding } : {}),
    perform: () => {
      performed.push(id);
    },
  });

const testActions = [
  action('t.save', 'Ctrl+S'),
  action('t.format', 'Ctrl+K Ctrl+F'),
  action('t.palette', 'Ctrl+Shift+P'),
  action('t.rename', 'F2'),
  action('t.plain', 'D'),
  action('t.editorDelete'),
  action('t.globalDelete', 'Delete'),
];

function testModule(extra: LayerDefinition = {}) {
  const layer = registerActions(...testActions);
  return defineModule({
    id: 't',
    displayName: 't',
    version: '1.0.0',
    layer: {
      ...layer,
      Shortcuts: [
        ...(layer['Shortcuts'] ?? []),
        {
          id: 'editor-delete',
          attrs: { keys: 'Delete', action: 't.editorDelete', scope: 'editor' },
        },
        { id: 'reserved', attrs: { keys: 'Ctrl+W', action: 't.save' } },
        { id: 'garbage', attrs: { keys: 'Ctrl+', action: 't.save' } },
        { id: 'no-action', attrs: { keys: 'Ctrl+J' } },
      ],
      ...extra,
    },
  });
}

async function setup(
  options: { storage?: StorageService; extra?: LayerDefinition; chordTimeoutMs?: number } = {},
) {
  performed.length = 0;
  const test = await createTestPlatform({
    modules: [coreModule, uiModule, actionsModule, testModule(options.extra)],
    providers: [
      provideMeridianActions({ isMac: false, chordTimeoutMs: options.chordTimeoutMs ?? 3000 }),
    ],
    ...(options.storage ? { storage: options.storage } : {}),
  });
  return { ...test, keys: test.inject(KeybindingService), status: test.inject(StatusDisplayer) };
}

/** Dispatches a keydown on `target`, routed to the service like the shell does. */
function press(
  keys: KeybindingService,
  init: KeyboardEventInit,
  target: EventTarget = document.body,
) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  let handled = false;
  const listener = (e: Event) => {
    handled = keys.handle(e as KeyboardEvent);
  };
  document.addEventListener('keydown', listener);
  target.dispatchEvent(event);
  document.removeEventListener('keydown', listener);
  return { handled, prevented: event.defaultPrevented };
}

const ctrl = (key: string) => ({ key: key.toLowerCase(), code: `Key${key}`, ctrlKey: true });

describe('KeybindingService', () => {
  describe('bindings and profiles', () => {
    it('collects bindings from Shortcuts, skipping reserved, malformed and incomplete ones with warnings', async () => {
      const { keys, log } = await setup();
      expect(keys.bindingsFor('t.save')).toEqual([
        { id: 't.save', keys: ['Ctrl+S'], action: 't.save', scope: null },
      ]);
      expect(
        keys
          .bindings()
          .some((b) => b.id === 'reserved' || b.id === 'garbage' || b.id === 'no-action'),
      ).toBe(false);
      const warnings = log
        .records()
        .filter((r) => r.source === 'meridian.keybindings')
        .map((r) => r.message);
      expect(warnings).toEqual([
        'Ignoring key binding "reserved": the browser reserves Ctrl+W.',
        'Ignoring key binding "garbage": cannot parse "Ctrl+".',
      ]);
    });

    it('shows shortcuts for menus, preferring global bindings', async () => {
      const { keys } = await setup();
      expect(keys.shortcutFor('t.format')).toBe('Ctrl+K Ctrl+F');
      expect(keys.shortcutFor('t.editorDelete')).toBe('Delete');
      expect(keys.shortcutFor('meridian.redo')).toBe('Ctrl+Y');
      expect(keys.shortcutFor('t.none')).toBeNull();
    });

    it('switches profiles, which override and remove bindings, and remembers the choice', async () => {
      const storage = memoryStorage();
      const first = await setup({
        storage,
        extra: { 'Keymaps/eclipse': [{ id: 't.save', attrs: { keys: '' } }] },
      });
      expect(first.keys.profiles().map((p) => p.id)).toEqual(['default', 'eclipse']);
      expect(first.keys.profile()).toBe('default');
      expect(first.keys.shortcutFor('meridian.rename')).toBe('F2');

      first.keys.setProfile('eclipse');
      expect(first.keys.shortcutFor('meridian.rename')).toBe('Alt+Shift+R');
      expect(first.keys.bindingsFor('t.save')).toEqual([]);

      await vi.waitFor(async () => {
        expect(await storage.get('prefs/meridian.actions', 'keymap')).toBe('eclipse');
      });
      TestBed.resetTestingModule();
      const second = await setup({ storage });
      expect(second.keys.profile()).toBe('eclipse');
    });

    it('falls back to the default profile when the chosen one is gone', async () => {
      const { keys } = await setup();
      keys.setProfile('vanished');
      expect(keys.profile()).toBe('default');
    });

    it('formats Meta as Cmd on macOS', async () => {
      await createTestPlatform({
        modules: [coreModule, uiModule, actionsModule],
        providers: [provideMeridianActions({ isMac: true })],
      });
      expect(TestBed.inject(KeybindingService).format(['Meta+S'])).toBe('Cmd+S');
    });
  });

  describe('handling keys', () => {
    it('performs the bound action and prevents the browser default', async () => {
      const { keys } = await setup();
      expect(press(keys, ctrl('S'))).toEqual({ handled: true, prevented: true });
      expect(press(keys, { key: 'F2', code: 'F2' }).handled).toBe(true);
      await Promise.resolve();
      expect(performed).toEqual(['t.save', 't.rename']);
    });

    it('ignores unbound keys, lone modifiers and events a focused view already handled', async () => {
      const { keys } = await setup();
      expect(press(keys, ctrl('Q'))).toEqual({ handled: false, prevented: false });
      expect(press(keys, { key: 'Control', ctrlKey: true }).handled).toBe(false);
      const handledByView = new KeyboardEvent('keydown', {
        key: 's',
        code: 'KeyS',
        ctrlKey: true,
        cancelable: true,
      });
      handledByView.preventDefault();
      expect(keys.handle(handledByView)).toBe(false);
    });

    it('runs chords, showing the pending stroke in the status bar', async () => {
      const { keys, status } = await setup();
      expect(press(keys, ctrl('K'))).toEqual({ handled: true, prevented: true });
      expect(keys.pending()).toEqual(['Ctrl+K']);
      expect(status.text()).toBe('Ctrl+K was pressed. Waiting for the next key…');

      press(keys, ctrl('F'));
      await Promise.resolve();
      expect(performed).toEqual(['t.format']);
      expect(keys.pending()).toEqual([]);
      expect(status.text()).toBe('');
    });

    it('reports a chord that is not a command, and cancels chords with Escape or a timeout', async () => {
      vi.useFakeTimers();
      try {
        const { keys, status } = await setup({ chordTimeoutMs: 1000 });
        press(keys, ctrl('K'));
        expect(press(keys, ctrl('X')).prevented).toBe(true);
        expect(status.text()).toBe('The key combination Ctrl+K Ctrl+X is not a command.');

        press(keys, ctrl('K'));
        expect(press(keys, { key: 'Escape', code: 'Escape' }).handled).toBe(true);
        expect(keys.pending()).toEqual([]);
        expect(status.text()).toBe('');

        press(keys, ctrl('K'));
        vi.advanceTimersByTime(1000);
        expect(keys.pending()).toEqual([]);
        expect(status.text()).toBe('');
      } finally {
        vi.useRealTimers();
      }
    });

    it('prefers bindings of the innermost key scope around the focus', async () => {
      @Component({
        imports: [KeyScope],
        template: `
          <div mpKeyScope="window">
            <div mpKeyScope="editor"><button id="in-editor">x</button></div>
            <button id="outside">y</button>
          </div>
        `,
      })
      class Scopes {}
      const { keys } = await setup();
      const fixture = TestBed.createComponent(Scopes);
      await fixture.whenStable();
      const host = fixture.nativeElement as HTMLElement;
      document.body.appendChild(host);
      try {
        const inEditor = host.querySelector('#in-editor') ?? document.body;
        const outside = host.querySelector('#outside') ?? document.body;
        press(keys, { key: 'Delete', code: 'Delete' }, inEditor);
        press(keys, { key: 'Delete', code: 'Delete' }, outside);
        await Promise.resolve();
        expect(performed).toEqual(['t.editorDelete', 't.globalDelete']);
      } finally {
        host.remove();
      }
    });

    it('resolves conflicting bindings: the later registration wins, unless only another is enabled', async () => {
      const blocked = signal(false);
      const conflict = defineModule({
        id: 't.conflict',
        displayName: 'conflict',
        version: '1.0.0',
        layer: registerActions(
          defineAction({
            id: 't.late',
            category: 'Test',
            displayName: 'late',
            keybinding: 'Ctrl+S',
            enabledWhen: () => !blocked(),
            perform: () => void performed.push('t.late'),
          }),
        ),
      });
      const test = await createTestPlatform({
        modules: [coreModule, uiModule, actionsModule, testModule(), conflict],
        providers: [provideMeridianActions({ isMac: false })],
      });
      const keys = test.inject(KeybindingService);
      performed.length = 0;
      press(keys, ctrl('S'));
      blocked.set(true);
      press(keys, ctrl('S'));
      await Promise.resolve();
      expect(performed).toEqual(['t.late', 't.save']);
    });

    it('leaves plain keys and text-editing shortcuts to text fields', async () => {
      const { keys } = await setup();
      const input = document.createElement('input');
      const area = document.createElement('textarea');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      const editable = document.createElement('div');
      editable.contentEditable = 'true';
      Object.defineProperty(editable, 'isContentEditable', { value: true });
      document.body.append(input, area, checkbox, editable);
      try {
        expect(press(keys, { key: 'd', code: 'KeyD' }, input).handled).toBe(false);
        expect(press(keys, { key: 'Delete', code: 'Delete' }, area).handled).toBe(false);
        expect(press(keys, { key: 'd', code: 'KeyD' }, editable).handled).toBe(false);
        expect(press(keys, { key: 'z', code: 'KeyZ', ctrlKey: true }, input).handled).toBe(false);
        expect(press(keys, ctrl('S'), input).handled).toBe(true);
        expect(press(keys, { key: 'F2', code: 'F2' }, input).handled).toBe(true);
        expect(press(keys, { key: 'd', code: 'KeyD' }, checkbox).handled).toBe(true);
        expect(press(keys, { key: 'd', code: 'KeyD' }).handled).toBe(true);
      } finally {
        input.remove();
        area.remove();
        checkbox.remove();
        editable.remove();
      }
    });
  });
});
