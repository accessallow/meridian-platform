import { Component, inject, input, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { actionsModule, ActionService, provideMeridianActions } from '@meridian/actions';
import { coreModule, defineModule, mergeLayers } from '@meridian/core';
import { createTestPlatform, TestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { DialogDisplayer } from './dialog-displayer';
import { newAction } from './dialogs-actions';
import { dialogsModule } from './dialogs-module';
import {
  DialogDescriptor,
  DialogResult,
  InputLineDescriptor,
  NotifyDescriptor,
} from './notify-descriptor';
import { registerTemplates, registerWizards, templateCategory, WizardService } from './templates';
import { WizardDescriptor, WizardPanelContext } from './wizard';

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

const pane = () => document.querySelector<HTMLElement>('.cdk-overlay-pane');

/** The button labelled `label` in the open dialog. */
function button(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll<HTMLButtonElement>('.cdk-overlay-pane button')].find(
    (b) => b.textContent.trim() === label,
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
}

function key(target: Element, name: string): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
}

@Component({
  selector: 'mp-test-form',
  template: `<input aria-label="Name" (input)="set($event)" />`,
})
class TestForm {
  private readonly descriptor = inject(DialogDescriptor);
  readonly greeting = input('');

  constructor() {
    this.descriptor.valid.set(false);
  }

  set(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.descriptor.valid.set(value.length > 0);
    if (value === 'warn') this.descriptor.warning.set('Careful.');
  }
}

@Component({
  selector: 'mp-test-text-panel',
  template: `<input aria-label="Value" [value]="value()()" (input)="set($event)" />`,
})
class TextPanel {
  readonly value = input.required<WritableSignal<string>>();
  readonly context = inject(WizardPanelContext);

  set(event: Event): void {
    this.value().set((event.target as HTMLInputElement).value);
  }
}

@Component({ selector: 'mp-test-plain-panel', template: `<p>Plain</p>` })
class PlainPanel {
  readonly context = inject(WizardPanelContext);

  constructor() {
    this.context.info.set('Just information.');
  }
}

function textWizard(finish: (value: string) => Promise<string> | string) {
  const kind = signal('a');
  const name = signal('');
  return {
    kind,
    name,
    wizard: new WizardDescriptor({
      title: 'Test Wizard',
      panels: () => [
        { id: 'kind', title: 'Kind', component: () => TextPanel, inputs: { value: kind } },
        kind() === 'b'
          ? { id: 'plain', title: 'Plain B', component: () => PlainPanel }
          : {
              id: 'name',
              title: 'Name',
              component: () => TextPanel,
              inputs: { value: name },
              validate: () => (name() ? null : 'Enter a name.'),
            },
        { id: 'done', title: 'Done', component: () => PlainPanel },
      ],
      finish: () => finish(name()),
    }),
  };
}

const current = () => document.querySelector('.steps li.current')?.textContent.trim();

const steps = () => [...document.querySelectorAll('.steps li')].map((li) => li.textContent.trim());

describe('dialogs', () => {
  let test: TestPlatform;
  let displayer: DialogDisplayer;

  beforeEach(async () => {
    test = await createTestPlatform({
      modules: [coreModule, uiModule, actionsModule, dialogsModule],
      providers: [provideMeridianActions({ isMac: false })],
    });
    displayer = test.inject(DialogDisplayer);
  });

  afterEach(async () => {
    displayer.closeAll();
    await settle();
  });

  it('shows a message and resolves with ok', async () => {
    const result = displayer.notify(new NotifyDescriptor.Message('Saved.', 'warning'));
    const dialog = await until(() => document.querySelector('[role="alertdialog"]'));
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.textContent).toContain('Warning');
    expect(dialog.textContent).toContain('Saved.');
    const labelledBy = dialog.getAttribute('aria-labelledby') ?? '';
    expect(document.getElementById(labelledBy)?.textContent).toBe('Warning');
    button('OK').click();
    await expect(result).resolves.toBe('ok');
  });

  it('asks a confirmation and closes with Escape or Enter', async () => {
    const descriptor = new NotifyDescriptor.Confirmation('Delete it?', {
      title: 'Confirm',
      optionType: 'yesNo',
    });
    expect(descriptor.options.map((o) => o.id)).toEqual(['yes', 'no']);
    let result = displayer.notify(descriptor);
    await until(pane);
    key(await until(() => document.querySelector('mp-dialog-frame')), 'Escape');
    await expect(result).resolves.toBe('closed');
    await settle();

    result = displayer.notify(descriptor);
    const frame = await until(() => document.querySelector('mp-dialog-frame p'));
    key(frame, 'Enter');
    await expect(result).resolves.toBe('yes');
    await settle();

    result = displayer.notify(new NotifyDescriptor.Confirmation('Save?'));
    await until(pane);
    button('Cancel').click();
    await expect(result).resolves.toBe('cancel');
  });

  it('validates an input line', async () => {
    const descriptor = new NotifyDescriptor.InputLine('Name:', 'Rename', {
      value: 'x',
      validate: (text) => (text.trim() ? null : 'The name cannot be empty.'),
    });
    expect(descriptor).toBeInstanceOf(InputLineDescriptor);
    const result = displayer.notify(descriptor);
    const field = await until(() =>
      document.querySelector<HTMLInputElement>('.cdk-overlay-pane input'),
    );
    expect(field.value).toBe('x');
    field.value = ' ';
    field.dispatchEvent(new Event('input'));
    await settle();
    expect(button('OK').disabled).toBe(true);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(pane()?.textContent).toContain('The name cannot be empty.');
    key(field, 'Enter');
    await settle();
    expect(pane()).not.toBeNull();
    field.value = 'Acme';
    field.dispatchEvent(new Event('input'));
    await settle();
    key(field, 'Enter');
    await expect(result).resolves.toBe('ok');
    expect(descriptor.inputText()).toBe('Acme');
  });

  it('enables OK only while a custom dialog is valid, and stays open when accept fails', async () => {
    let attempts = 0;
    const descriptor = new DialogDescriptor({
      title: 'Custom',
      component: () => Promise.resolve(TestForm),
      inputs: { greeting: 'hi' },
      width: '300px',
      accept: (option) => {
        attempts++;
        if (attempts === 1) throw new Error(`Cannot ${option} yet.`);
      },
    });
    const result = displayer.notify(descriptor);
    const field = await until(() => document.querySelector<HTMLInputElement>('mp-test-form input'));
    await settle();
    expect(document.activeElement).toBe(field);
    expect(button('OK').disabled).toBe(true);
    field.value = 'warn';
    field.dispatchEvent(new Event('input'));
    await settle();
    expect(button('OK').disabled).toBe(false);
    expect(pane()?.textContent).toContain('Careful.');
    button('OK').click();
    await settle();
    expect(pane()?.textContent).toContain('Cannot ok yet.');
    button('OK').click();
    await expect(result).resolves.toBe('ok');
    expect(attempts).toBe(2);
  });

  it('reports a dialog component that fails to load', async () => {
    const descriptor = new DialogDescriptor({
      title: 'Broken',
      component: () => Promise.reject(new Error('Chunk failed.')),
    });
    const result: Promise<DialogResult> = displayer.notify(descriptor);
    await until(() => (pane()?.textContent.includes('Chunk failed.') ? pane() : null));
    expect(descriptor.canAccept()).toBe(false);
    button('Cancel').click();
    await expect(result).resolves.toBe('cancel');
  });

  it('runs a branching wizard with validation, Back, Next and Finish', async () => {
    const { kind, name, wizard } = textWizard(async (value) => {
      await Promise.resolve();
      return `created ${value}`;
    });
    const result = displayer.runWizard(wizard);
    const field = await until(() =>
      document.querySelector<HTMLInputElement>('mp-test-text-panel input'),
    );
    expect(steps()).toEqual(['Kind', 'Name', 'Done']);
    expect(document.querySelector('.steps li.current')?.getAttribute('aria-current')).toBe('step');
    expect(button('Back').disabled).toBe(true);
    expect(button('Finish').disabled).toBe(true);
    await settle();
    expect(document.activeElement).toBe(field);

    // Branch: kind "b" replaces the Name panel.
    kind.set('b');
    await settle();
    expect(steps()).toEqual(['Kind', 'Plain B', 'Done']);
    kind.set('a');
    await settle();
    button('Next').click();
    await until(() => (pane()?.textContent.includes('Enter a name.') ? pane() : null));
    expect(button('Next').disabled).toBe(true);
    name.set('Acme');
    await settle();
    key(must(document.querySelector('.panel')), 'Enter');
    await until(() => document.querySelector('mp-test-plain-panel'));
    expect(pane()?.textContent).toContain('Just information.');
    button('Back').click();
    await until(() => document.querySelector('mp-test-text-panel'));
    expect(document.querySelector('.steps li.current')?.textContent.trim()).toBe('Name');
    button('Next').click();
    await until(() => document.querySelector('mp-test-plain-panel'));
    expect(button('Finish').disabled).toBe(false);
    key(must(document.querySelector('.panel')), 'Enter');
    await expect(result).resolves.toBe('created Acme');
  });

  it('shows finish progress and errors, and aborts on Cancel', async () => {
    let attempts = 0;
    let aborted = false;
    const gate: { release?: () => void } = {};
    const wizard = new WizardDescriptor<string>({
      title: 'Slow',
      panels: () => [{ id: 'only', title: 'Only', component: () => PlainPanel }],
      finish: (progress) => {
        attempts++;
        progress.report('Working…', 0.5);
        if (attempts === 1) return Promise.reject(new Error('Disk full.'));
        progress.signal.addEventListener('abort', () => {
          aborted = true;
        });
        return new Promise<string>((resolve) => {
          gate.release = () => {
            resolve('late');
          };
        });
      },
    });
    const result = displayer.runWizard(wizard);
    await until(() => document.querySelector('mp-test-plain-panel'));
    button('Finish').click();
    await until(() => (pane()?.textContent.includes('Disk full.') ? pane() : null));
    button('Finish').click();
    const bar = await until(() => document.querySelector('.cdk-overlay-pane progress'));
    expect(bar.getAttribute('value')).toBe('0.5');
    expect(pane()?.textContent).toContain('Working…');
    expect(button('Finish').disabled).toBe(true);
    button('Cancel').click();
    await expect(result).resolves.toBeNull();
    expect(aborted).toBe(true);
    gate.release?.();
  });

  it('presses buttons with Alt and their underlined letter, and keeps Alt keys in the dialog', async () => {
    const alt = (target: Element, code: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key: code.slice(3).toLowerCase(),
        code,
        altKey: true,
        bubbles: true,
        cancelable: true,
        ...init,
      });
      target.dispatchEvent(event);
      return event;
    };
    const reached: string[] = [];
    const listener = (event: KeyboardEvent) => reached.push(event.code);
    document.addEventListener('keydown', listener);
    try {
      const result = displayer.notify(
        new NotifyDescriptor.Confirmation('Delete it?', { optionType: 'yesNo' }),
      );
      const frame = await until(() => document.querySelector('mp-dialog-frame p'));
      expect(button('Yes').getAttribute('aria-keyshortcuts')).toBe('Alt+Y');
      expect(button('Yes').querySelector('.mp-mnemonic')?.textContent).toBe('Y');
      // A letter no button has stays in the dialog and does nothing.
      expect(alt(frame, 'KeyQ').defaultPrevented).toBe(false);
      expect(alt(frame, 'KeyN', { ctrlKey: true }).defaultPrevented).toBe(false);
      expect(alt(frame, 'Digit1').defaultPrevented).toBe(false);
      expect(reached).toEqual(['KeyN', 'Digit1']);
      expect(alt(frame, 'KeyN').defaultPrevented).toBe(true);
      await expect(result).resolves.toBe('no');
      await settle();

      // Disabled buttons are skipped: Back on the first wizard page.
      void displayer.runWizard(textWizard((v) => v).wizard);
      const field = await until(() =>
        document.querySelector<HTMLInputElement>('mp-test-text-panel input'),
      );
      expect(button('Next').getAttribute('aria-keyshortcuts')).toBe('Alt+N');
      expect(button('Back').disabled).toBe(true);
      expect(alt(field, 'KeyB').defaultPrevented).toBe(false);
      expect(current()).toBe('Kind');
      alt(field, 'KeyN');
      await settle();
      expect(current()).toBe('Name');
      alt(await until(() => document.querySelector('mp-wizard-frame')), 'KeyB');
      await settle();
      expect(current()).toBe('Kind');
    } finally {
      document.removeEventListener('keydown', listener);
    }
  });

  it('closes a wizard with Escape', async () => {
    const { wizard } = textWizard((v) => v);
    const result = displayer.runWizard(wizard);
    key(await until(() => document.querySelector('mp-wizard-frame')), 'Escape');
    await expect(result).resolves.toBeNull();
  });

  it('keeps the focus inside a wizard on a panel without fields', async () => {
    const plain = (id: string) => ({ id, title: id, component: () => PlainPanel });
    const result = displayer.runWizard(
      new WizardDescriptor({
        title: 'Plain',
        panels: () => [plain('one'), { ...plain('two'), validate: () => 'Not yet.' }],
        finish: () => 'done',
      }),
    );
    await until(() => document.querySelector('mp-test-plain-panel'));
    button('Next').focus();
    button('Next').click();
    await until(() => (current() === 'two' ? true : null));
    await until(() => (document.activeElement?.matches('.panel') ? true : null));
    key(document.activeElement ?? document.body, 'Escape');
    await expect(result).resolves.toBeNull();
  });

  it('nests wizards and finishes on a finishable panel', async () => {
    const inner = new WizardDescriptor({
      title: 'Inner',
      panels: () => [
        { id: 'x', title: 'X', component: () => PlainPanel, finishable: true },
        { id: 'y', title: 'Y', component: () => PlainPanel },
      ],
      finish: () => 'inner',
    });
    const outer = new WizardDescriptor({
      title: 'Outer',
      panels: () => [inner],
      finish: (progress) => inner.finish(progress),
    });
    expect(outer.panels().map((p) => p.id)).toEqual(['x', 'y']);
    const result = displayer.runWizard(outer);
    await until(() => document.querySelector('mp-test-plain-panel'));
    expect(button('Finish').disabled).toBe(false);
    button('Finish').click();
    await expect(result).resolves.toBe('inner');
  });

  describe('templates and registered wizards', () => {
    const created: string[] = [];
    const templatesModule = defineModule({
      id: 'test.templates',
      displayName: 'Templates',
      version: '1.0.0',
      dependencies: { 'meridian.dialogs': '^0.1.0' },
      layer: mergeLayers(
        templateCategory('things', 'Things', 100),
        templateCategory('empty', 'Empty', 200),
        registerTemplates(
          {
            id: 'thing',
            category: 'things',
            displayName: 'Thing',
            description: 'Creates a thing.',
            icon: 'file',
            position: 100,
            wizard: () => () => textWizard((v) => (created.push(v), v)).wizard,
          },
          {
            id: 'broken',
            category: 'things',
            displayName: 'Broken',
            position: 200,
            wizard: () => Promise.reject(new Error('Gone.')),
          },
          {
            id: 'other',
            category: 'more',
            displayName: 'Other',
            wizard: () => () => textWizard((v) => v).wizard,
          },
        ),
        registerWizards({
          id: 'test.wizard',
          displayName: 'Test',
          wizard: () => () => textWizard((v) => v).wizard,
        }),
      ),
    });

    beforeEach(async () => {
      TestBed.resetTestingModule();
      test = await createTestPlatform({
        modules: [coreModule, uiModule, actionsModule, dialogsModule, templatesModule],
        providers: [provideMeridianActions({ isMac: false })],
      });
      displayer = test.inject(DialogDisplayer);
    });

    it('lists categories with templates and enables File › New…', () => {
      const service = test.inject(WizardService);
      expect(service.categories().map((c) => [c.id, c.displayName])).toEqual([
        ['things', 'Things'],
        ['more', 'more'],
      ]);
      const state = test.inject(ActionService).state(newAction);
      expect(state.enabled()).toBe(true);
    });

    it('chooses a template, then continues with its panels', async () => {
      const result = test.inject(WizardService).newFromTemplate();
      const categories = await until(() => {
        const boxes = [
          ...document.querySelectorAll<HTMLElement>('mp-choose-template-panel [role="listbox"]'),
        ];
        return boxes.length ? boxes : null;
      });
      const [categoryBox, templateBox] = categories;
      if (!categoryBox || !templateBox) throw new Error('missing lists');
      await until(() => (steps().length === 4 ? steps() : null));
      expect(templateBox.querySelector('[aria-selected="true"]')?.textContent).toContain('Thing');
      expect(pane()?.textContent).toContain('Creates a thing.');

      key(templateBox, 'ArrowDown');
      await until(() => (pane()?.textContent.includes('Gone.') ? pane() : null));
      expect(button('Next').disabled).toBe(true);
      key(categoryBox, 'End');
      await settle();
      expect(templateBox.querySelector('[aria-selected="true"]')?.textContent).toContain('Other');
      key(categoryBox, 'Home');
      await settle();
      must(templateBox.querySelector<HTMLElement>('[role="option"]')).click();
      await until(() => (steps().length === 4 ? steps() : null));
      expect(steps()).toEqual(['Choose Template', 'Kind', 'Name', 'Done']);

      button('Next').click();
      await until(() => document.querySelector('mp-test-text-panel'));
      button('Next').click();
      await until(() => (current() === 'Name' ? current() : null));
      await settle();
      const field = await until(() =>
        document.querySelector<HTMLInputElement>('mp-test-text-panel input'),
      );
      expect(field.value).toBe('');
      field.value = 'Widget';
      field.dispatchEvent(new Event('input'));
      await settle();
      button('Next').click();
      await until(() => document.querySelector('mp-test-plain-panel'));
      button('Finish').click();
      await expect(result).resolves.toBe('Widget');
      expect(created).toEqual(['Widget']);
    });

    it('runs a registered wizard and rejects unknown ones', async () => {
      const service = test.inject(WizardService);
      await expect(service.run('missing')).rejects.toThrow('No wizard "missing"');
      const result = service.run('test.wizard');
      key(await until(() => document.querySelector('mp-wizard-frame')), 'Escape');
      await expect(result).resolves.toBeNull();
    });

    it('explains when no templates are installed', async () => {
      TestBed.resetTestingModule();
      test = await createTestPlatform({
        modules: [coreModule, uiModule, actionsModule, dialogsModule],
        providers: [provideMeridianActions({ isMac: false })],
      });
      displayer = test.inject(DialogDisplayer);
      expect(test.inject(ActionService).state(newAction).enabled()).toBe(false);
      const result = test.inject(WizardService).newFromTemplate();
      await until(() =>
        pane()?.textContent.includes('No templates are installed.') ? pane() : null,
      );
      button('Cancel').click();
      await expect(result).resolves.toBeNull();
    });
  });
});

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('Missing value');
  return value;
}
