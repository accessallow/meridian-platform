import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActionService,
  actionsModule,
  CallbackKeys,
  GlobalActionMap,
  provideMeridianActions,
} from '@meridian/actions';
import {
  coreModule,
  defineModule,
  ExitGuard,
  GlobalContext,
  LifecycleManager,
  mergeLayers,
  StorageService,
} from '@meridian/core';
import { DialogDisplayer, dialogsModule, WizardService } from '@meridian/dialogs';
import { explorerModule } from '@meridian/explorer';
import { NodeClipboard, nodesModule } from '@meridian/nodes';
import { createTestPlatform, TestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import {
  provideMeridianWindows,
  ViewContext,
  WindowManager,
  windowsModule,
  Workspace,
} from '@meridian/windows';
import { Savable } from './capabilities';
import {
  DataNode,
  DataObject,
  DataObjects,
  DOCUMENT_VIEW_ID,
  registerDataObjectFactory,
} from './data-object';
import { withExtension } from './file-templates';
import { registerMimeTypes } from './mime';
import { MultiViewElementContext, registerMultiViewElements } from './multiview';
import { MultiViewEditor } from './multiview-editor';
import { MemoryResourceProvider } from './resource-provider';
import { RESOURCE_PROVIDER, ResourceObject, ResourceSystem } from './resource-system';
import { resourcesModule } from './resources-module';
import { SavableRegistry } from './savable-registry';
import { TextEdit } from './text-edit';
import { UndoRedoManager } from './undo-redo';

class NoteDataObject extends DataObject {
  readonly kind = 'note';
}

@Component({
  selector: 'mp-test-preview',
  template: `<p class="preview">{{ context.dataObject.text() }}</p>`,
})
class PreviewElement {
  readonly context = inject(MultiViewElementContext);

  constructor() {
    this.context.toolbar.set([
      {
        id: 'shout',
        label: 'Shout',
        icon: 'plus',
        run: () => {
          this.shout();
        },
      },
    ]);
  }

  shout(): void {
    const data = this.context.dataObject;
    const before = data.text() ?? '';
    data.setText(before.toUpperCase());
    this.context.undoRedo.addEdit(new TextEdit(data, 'Shout', before, before.toUpperCase(), false));
  }
}

const testModule = defineModule({
  id: 'test.notes',
  displayName: 'Notes',
  version: '1.0.0',
  dependencies: { 'meridian.resources': '^0.1.0' },
  layer: mergeLayers(
    registerMimeTypes({ mimeType: 'text/x-note', extensions: ['note'], icon: 'info' }),
    registerDataObjectFactory(
      'text/x-note',
      () => (resource: ResourceObject) =>
        resource.name().startsWith('plain') ? null : new NoteDataObject(resource),
    ),
    registerMultiViewElements({
      id: 'preview',
      mimeType: 'text/x-note',
      displayName: 'Preview',
      position: 100,
      component: () => PreviewElement,
    }),
  ),
});

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

async function until<T>(fixture: ComponentFixture<unknown>, find: () => T | null | undefined) {
  for (let i = 0; i < 30; i++) {
    const found = find();
    if (found) return found;
    await settle(fixture);
  }
  throw new Error('Never appeared.');
}

function el(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
}

/** Clicks the button labelled `label` in the open dialog. */
async function answer(fixture: ComponentFixture<unknown>, label: string): Promise<string> {
  const dialog = await until(fixture, () => document.querySelector('mp-dialog-frame'));
  const text = dialog.textContent;
  const button = [...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
  if (!button) throw new Error(`No button ${label}`);
  button.click();
  return text;
}

describe('resources', () => {
  let test: TestPlatform;
  let provider: MemoryResourceProvider;
  let fixture: ComponentFixture<Workspace>;
  let windows: WindowManager;
  let dataObjects: DataObjects;
  let system: ResourceSystem;

  beforeEach(async () => {
    provider = new MemoryResourceProvider({
      '/docs/readme.txt': 'hello',
      '/docs/data.json': '{"a":1}',
      '/docs/todo.note': 'buy milk',
      '/docs/plain.note': 'plain',
      '/docs/image.png': 'binary',
    });
    test = await createTestPlatform({
      modules: [
        coreModule,
        uiModule,
        actionsModule,
        nodesModule,
        windowsModule,
        dialogsModule,
        explorerModule,
        resourcesModule,
        testModule,
      ],
      providers: [
        provideMeridianActions({ isMac: false }),
        provideMeridianWindows(),
        { provide: RESOURCE_PROVIDER, useValue: provider },
      ],
    });
    windows = test.inject(WindowManager);
    await windows.restore();
    fixture = TestBed.createComponent(Workspace);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    dataObjects = test.inject(DataObjects);
    system = test.inject(ResourceSystem);
  });

  afterEach(() => {
    TestBed.inject(DialogDisplayer).closeAll();
    document.body.querySelectorAll('mp-workspace').forEach((e) => {
      e.remove();
    });
  });

  const find = async (path: string) => {
    const data = await dataObjects.findPath(path);
    if (!data) throw new Error(`No ${path}`);
    return data;
  };

  it('finds DataObjects through factories along the MIME chain, once per resource', async () => {
    const note = await find('/docs/todo.note');
    expect(note).toBeInstanceOf(NoteDataObject);
    expect(await find('/docs/todo.note')).toBe(note);
    expect(dataObjects.existing(note.resource)).toBe(note);
    expect(await find('/docs/plain.note')).not.toBeInstanceOf(NoteDataObject);
    expect(await dataObjects.findPath('/missing')).toBeNull();
    expect(note.lookup.lookup(DataNode)).toBe(note.nodeDelegate);
    expect(note.nodeDelegate.icon()).toBe('info');
  });

  it('tracks modifications, Savable and the registry, and saves or reverts', async () => {
    const data = await find('/docs/readme.txt');
    const savables = test.inject(SavableRegistry);
    expect(await data.load()).toBe('hello');
    expect(data.lookup.lookup(Savable)).toBeNull();
    data.setText('hello');
    expect(data.modified()).toBe(false);
    data.setText('hello world');
    expect(data.modified()).toBe(true);
    expect(data.lookup.lookup(Savable)).toBe(data.savable);
    expect(savables.savables()).toEqual([data.savable]);
    expect(savables.hasUnsavedChanges()).toBe(true);
    await data.save();
    expect(await provider.read('/docs/readme.txt')).toBe('hello world');
    expect(savables.hasChanges()).toBe(false);
    await data.save();
    data.setText('oops');
    await data.revert();
    expect(data.text()).toBe('hello world');
    expect(data.modified()).toBe(false);

    await provider.write('/docs/readme.txt', 'changed elsewhere');
    await vi.waitFor(() => {
      expect(data.text()).toBe('changed elsewhere');
    });
  });

  it('is unmodified again when the text gets back to what was saved, as after Undo', async () => {
    const data = await find('/docs/readme.txt');
    const savables = test.inject(SavableRegistry);
    await data.load();
    data.setText('hello there');
    expect(data.modified()).toBe(true);
    data.setText('hello');
    expect(data.modified()).toBe(false);
    expect(data.lookup.lookup(Savable)).toBeNull();
    expect(savables.hasChanges()).toBe(false);

    // After a save, the saved text is the clean one.
    data.setText('hello there');
    await data.save();
    data.setText('hello');
    expect(data.modified()).toBe(true);
    data.setText('hello there');
    expect(data.modified()).toBe(false);

    // A change made while the file is being written stays unsaved.
    data.setText('one');
    const saving = data.save();
    data.setText('two');
    await saving;
    expect(await provider.read('/docs/readme.txt')).toBe('one');
    expect(data.modified()).toBe(true);
    data.setText('one');
    expect(data.modified()).toBe(false);
  });

  it('handles Save and Save All, and asks before exiting', async () => {
    const a = await find('/docs/readme.txt');
    const b = await find('/docs/data.json');
    await a.load();
    await b.load();
    a.setText('A');
    b.setText('B');
    const actions = test.inject(GlobalActionMap);
    expect(actions.get(CallbackKeys.saveAll)?.enabled?.()).toBe(true);
    expect(actions.get(CallbackKeys.save)?.enabled?.()).toBe(false);
    const content = test.inject(GlobalContext);
    expect(content.lookup.lookupAll(Savable)).toEqual([]);

    await actions.get(CallbackKeys.saveAll)?.perform();
    expect(await provider.read('/docs/data.json')).toBe('B');

    a.setText('A2');
    const guards = test.lookup.lookupAll(ExitGuard);
    expect(guards).toContain(test.inject(SavableRegistry));
    let exiting = test.inject(LifecycleManager).exit();
    expect(await answer(fixture, 'Cancel')).toContain('Save the changes to "readme.txt"?');
    expect(await exiting).toBe(false);
    await settle(fixture);
    b.setText('B2');
    exiting = test.inject(LifecycleManager).exit();
    expect(await answer(fixture, 'Discard')).toContain('these 2 files');
    expect(await exiting).toBe(true);
    expect(a.modified()).toBe(false);
  });

  it('reports a failed save after trying every savable', async () => {
    const savables = test.inject(SavableRegistry);
    const calls: string[] = [];
    const failing: Savable = {
      displayName: (await find('/docs/readme.txt')).displayName,
      save: () => (calls.push('fail'), Promise.reject(new Error('disk full'))),
      discard: () => Promise.resolve(),
    };
    const working: Savable = { ...failing, save: () => (calls.push('ok'), Promise.resolve()) };
    savables.register(failing);
    savables.register(failing);
    savables.register(working);
    await expect(savables.saveAll()).rejects.toThrow('disk full');
    expect(calls).toEqual(['fail', 'ok']);
    expect(await savables.prompt([])).toBe('discard');
    const prompting = savables.prompt([working]);
    await answer(fixture, 'Save');
    expect(await prompting).toBe('save');
    savables.unregister(failing);
    savables.unregister(working);
  });

  it('opens a file on the element asked for, also in an open editor', async () => {
    const note = await find('/docs/todo.note');
    await note.open({ element: 'source' });
    const chosen = () =>
      document.querySelector('mp-multiview-editor [role="tab"][aria-selected="true"]')?.textContent;
    await until(fixture, () => chosen()?.trim() === 'Source');
    await note.open({ element: 'preview' });
    await until(fixture, () => chosen()?.trim() === 'Preview');
    await note.open();
    await settle(fixture);
    expect(chosen()?.trim()).toBe('Preview');
    // The same request again counts, after the reader went elsewhere.
    el(document, 'mp-multiview-editor [role="tab"]:last-of-type').click();
    await until(fixture, () => chosen()?.trim() === 'Source');
    await note.open({ element: 'preview' });
    await until(fixture, () => chosen()?.trim() === 'Preview');
  });

  it('opens a MultiView editor with switchable elements, toolbars and undo per element', async () => {
    const note = await find('/docs/todo.note');
    await note.open();
    const editor = await until(fixture, () => document.querySelector('mp-multiview-editor'));
    const tabs = await until(fixture, () => {
      const found = [...editor.querySelectorAll<HTMLElement>('[role="tab"]')];
      return found.length === 2 ? found : null;
    });
    expect(tabs.map((t) => t.textContent.trim())).toEqual(['Preview', 'Source']);
    expect(await until(fixture, () => editor.querySelector('.preview'))).toHaveProperty(
      'textContent',
      'buy milk',
    );
    const instance = windows.instances().find((i) => i.definition.id === DOCUMENT_VIEW_ID);
    if (!instance) throw new Error('No editor');
    const view = instance.context;
    expect(view.displayName()).toBe('todo.note');
    expect(view.tooltip()).toBe('/docs/todo.note');
    expect(view.icon()).toBe('info');
    expect(view.lookup.lookup(NoteDataObject)).toBe(note);

    el(editor, 'button[aria-label="Shout"]').click();
    await settle(fixture);
    expect(note.text()).toBe('BUY MILK');
    expect(view.dirty()).toBe(true);
    const actions = test.inject(ActionService);
    expect(view.undoRedo()?.canUndo()).toBe(true);
    await actions.perform('meridian.undo');
    expect(note.text()).toBe('buy milk');
    await actions.perform('meridian.redo');
    expect(note.text()).toBe('BUY MILK');

    tabs[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const source = await until(fixture, () =>
      editor.querySelector<HTMLTextAreaElement>('textarea[aria-label="Source of todo.note"]'),
    );
    await settle(fixture);
    expect(source.value).toBe('BUY MILK');
    expect(view.undoRedo()?.canUndo()).toBe(false);
    for (const key of ['ArrowLeft', 'End', 'Home', 'x']) {
      tabs[1]?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    }
    tabs[1]?.click();
    await settle(fixture);
    source.value = 'BUY MILK!';
    source.dispatchEvent(new Event('input'));
    source.value = 'BUY MILK!!';
    source.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(note.text()).toBe('BUY MILK!!');
    const undo = view.undoRedo() as UndoRedoManager;
    expect(undo.history()).toEqual([{ label: 'Typing', done: true }]);
    el(editor, 'button[aria-label="Wrap lines"]').click();
    await settle(fixture);
    expect(source.classList).toContain('wrap');

    const save = actions.find('meridian.save');
    if (!save) throw new Error('No Save action');
    expect(actions.state(save.action).enabled()).toBe(true);
    await actions.perform('meridian.save');
    expect(await provider.read('/docs/todo.note')).toBe('BUY MILK!!');
    await settle(fixture);
    expect(view.dirty()).toBe(false);
    expect((await windows.componentFor(instance.instanceId))?.instance).toBeInstanceOf(
      MultiViewEditor,
    );
    const state = view instanceof ViewContext ? 'ok' : 'no';
    expect(state).toBe('ok');
  });

  it('colours the source by the tokenizer along the MIME chain, and not when too long', async () => {
    const json = await find('/docs/data.json');
    await json.open();
    const editor = await until(fixture, () => document.querySelector('mp-multiview-editor'));
    const layer = await until(fixture, () => editor.querySelector('pre.highlight'));
    await settle(fixture);
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    const coloured = [...layer.querySelectorAll('span[class^="tk-"]')].map((s) => [
      s.textContent,
      s.className,
    ]);
    expect(coloured).toEqual([
      ['{', 'tk-punctuation'],
      ['"a"', 'tk-name'],
      [':', 'tk-punctuation'],
      ['1', 'tk-number'],
      ['}', 'tk-punctuation'],
    ]);
    const area = el(editor, 'textarea');
    expect(area.closest('.editor')?.classList).toContain('highlighted');

    // The copy follows the text area's scrolling and its text.
    area.scrollTop = 40;
    area.dispatchEvent(new Event('scroll'));
    json.setText('[false]');
    await settle(fixture);
    expect(layer.textContent).toBe('[false]\n ');
    expect(layer.querySelector('.tk-keyword')?.textContent).toBe('false');

    json.setText(`"${'x'.repeat(200_001)}"`);
    await settle(fixture);
    expect(editor.querySelector('pre.highlight')).toBeNull();
    expect(area.closest('.editor')?.classList).not.toContain('highlighted');
    await json.revert();
    await json.close();

    // Plain text has no tokenizer.
    const readme = await find('/docs/readme.txt');
    await readme.open();
    await until(fixture, () =>
      document.querySelector('textarea[aria-label="Source of readme.txt"]'),
    );
    await settle(fixture);
    expect(document.querySelector('mp-multiview-editor pre.highlight')).toBeNull();
  });

  it('formats JSON as one undoable edit and asks to save on close', async () => {
    const json = await find('/docs/data.json');
    await json.open();
    await json.open();
    expect(windows.instances().filter((i) => i.definition.id === DOCUMENT_VIEW_ID)).toHaveLength(1);
    const editor = await until(fixture, () => document.querySelector('mp-multiview-editor'));
    const format = await until(fixture, () =>
      editor.querySelector<HTMLButtonElement>('button[aria-label="Format JSON"]'),
    );
    await settle(fixture);
    format.click();
    await settle(fixture);
    expect(json.text()).toBe('{\n  "a": 1\n}\n');
    json.setText('{ broken');
    await settle(fixture);
    expect(format.disabled).toBe(true);

    let closing = json.close();
    expect(await answer(fixture, 'Cancel')).toContain('Save the changes to "data.json"?');
    expect(await closing).toBe(false);
    await settle(fixture);
    closing = json.close();
    await answer(fixture, 'Discard');
    expect(await closing).toBe(true);
    expect(json.text()).toBe('{"a":1}');
    expect(await json.close()).toBe(true);
  });

  it('restores an editor from its key, and explains missing files and types', async () => {
    await windows.open(DOCUMENT_VIEW_ID, { key: '/docs/readme.txt' });
    const editor = await until(fixture, () =>
      document.querySelector('mp-multiview-editor textarea'),
    );
    expect(editor).toBeTruthy();
    const readme = await find('/docs/readme.txt');
    const component = (
      await windows.componentFor(
        windows.instances().find((i) => i.context.key === '/docs/readme.txt')?.instanceId ?? '',
      )
    )?.instance as MultiViewEditor;
    expect(component.serializeState()).toEqual({ element: 'source', path: '/docs/readme.txt' });
    component.restoreState({ element: 'source' });
    component.restoreState(null);
    expect(await component.canClose()).toBe(true);

    await windows.open(DOCUMENT_VIEW_ID, { key: '/docs/gone.txt' });
    await until(fixture, () =>
      [...document.querySelectorAll('mp-multiview-editor [role="alert"]')].find((p) =>
        p.textContent.includes('/docs/gone.txt no longer exists'),
      ),
    );
    const image = await find('/docs/image.png');
    await image.open();
    await until(fixture, () =>
      [...document.querySelectorAll('mp-multiview-editor .problem')].find((p) =>
        p.textContent.includes('No editor is registered for content/unknown.'),
      ),
    );

    await readme.delete();
    await settle(fixture);
    expect(windows.instances().some((i) => i.context.key === '/docs/readme.txt')).toBe(false);
  });

  it('reopens the editor of a renamed file after a reload, and gives the old name its own', async () => {
    const readme = await find('/docs/readme.txt');
    await readme.open();
    await until(fixture, () => document.querySelector('mp-multiview-editor textarea'));
    await readme.rename('intro.txt');
    await settle(fixture);
    await windows.flush();
    const storage = test.inject(StorageService);
    fixture.destroy();

    // A new session over the same files and storage, as after a reload.
    TestBed.resetTestingModule();
    const next = await createTestPlatform({
      storage,
      modules: [
        coreModule,
        uiModule,
        actionsModule,
        nodesModule,
        windowsModule,
        dialogsModule,
        explorerModule,
        resourcesModule,
        testModule,
      ],
      providers: [
        provideMeridianActions({ isMac: false }),
        provideMeridianWindows(),
        { provide: RESOURCE_PROVIDER, useValue: provider },
      ],
    });
    const nextWindows = next.inject(WindowManager);
    await nextWindows.restore();
    const nextFixture = TestBed.createComponent(Workspace);
    document.body.appendChild(nextFixture.nativeElement as HTMLElement);
    const textarea = await until(nextFixture, () =>
      document.querySelector<HTMLTextAreaElement>('mp-multiview-editor textarea'),
    );
    expect(textarea.value).toBe('hello');
    expect(document.querySelector('mp-multiview-editor [role="alert"]')).toBeNull();
    const nextData = next.inject(DataObjects);
    const intro = await nextData.findPath('/docs/intro.txt');
    expect(intro?.modified()).toBe(false);

    // Opening the renamed file uses its restored editor; a new file under the old name gets its own.
    await intro?.open();
    expect(
      nextWindows.instances().filter((i) => i.context.viewId === DOCUMENT_VIEW_ID),
    ).toHaveLength(1);
    const docs = await nextData.findPath('/docs');
    await docs?.resource.createFile('readme.txt', 'new');
    const fresh = await nextData.findPath('/docs/readme.txt');
    await fresh?.open();
    await settle(nextFixture);
    const keys = nextWindows
      .instances()
      .filter((i) => i.context.viewId === DOCUMENT_VIEW_ID)
      .map((i) => i.context.key);
    expect(keys).toEqual(['/docs/readme.txt', '/docs/readme.txt#2']);
    nextFixture.destroy();
  });

  it('binds a background editor to its file after a reload, before it is ever shown', async () => {
    const readme = await find('/docs/readme.txt');
    await readme.open();
    await until(fixture, () => document.querySelector('mp-multiview-editor textarea'));
    await readme.rename('intro.txt');
    await (await find('/docs/data.json')).open();
    await settle(fixture);
    await windows.flush();
    const storage = test.inject(StorageService);
    fixture.destroy();

    TestBed.resetTestingModule();
    const next = await createTestPlatform({
      storage,
      modules: [
        coreModule,
        uiModule,
        actionsModule,
        nodesModule,
        windowsModule,
        dialogsModule,
        explorerModule,
        resourcesModule,
        testModule,
      ],
      providers: [
        provideMeridianActions({ isMac: false }),
        provideMeridianWindows(),
        { provide: RESOURCE_PROVIDER, useValue: provider },
      ],
    });
    const nextWindows = next.inject(WindowManager);
    await nextWindows.restore();
    const nextFixture = TestBed.createComponent(Workspace);
    document.body.appendChild(nextFixture.nativeElement as HTMLElement);
    await until(nextFixture, () => document.querySelector('mp-multiview-editor textarea'));
    const background = `${DOCUMENT_VIEW_ID}:/docs/readme.txt`;
    const tab = nextWindows.contextOf(background);
    // The tab shows the file it was saved with, although its editor has not been created.
    expect(tab?.displayName()).toBe('intro.txt');
    expect(tab?.tooltip()).toBe('/docs/intro.txt');
    const editors = () =>
      nextWindows.instances().filter((i) => i.context.viewId === DOCUMENT_VIEW_ID);
    expect(editors().map((e) => e.context.displayName())).toEqual(['intro.txt', 'data.json']);

    // A new file under the old name does not take over the background editor.
    const nextData = next.inject(DataObjects);
    const docs = await nextData.findPath('/docs');
    await docs?.resource.createFile('readme.txt', 'new');
    await (await nextData.findPath('/docs/readme.txt'))?.open();
    await settle(nextFixture);
    expect(editors().map((e) => e.context.key)).toEqual([
      '/docs/readme.txt',
      '/docs/data.json',
      '/docs/readme.txt#2',
    ]);
    nextWindows.activate(`${DOCUMENT_VIEW_ID}:/docs/data.json`);

    // Renamed again while in the background: the tab follows, and so does the saved path.
    const intro = await nextData.findPath('/docs/intro.txt');
    await intro?.rename('guide.txt');
    await settle(nextFixture);
    expect(tab?.displayName()).toBe('guide.txt');
    await vi.waitFor(() => {
      expect(nextWindows.savedState(background)).toEqual({
        element: 'source',
        path: '/docs/guide.txt',
      });
    });

    // Opening the file shows its editor rather than a second one.
    await intro?.open();
    expect(editors()).toHaveLength(3);
    expect(nextWindows.active()).toBe(background);
    nextFixture.destroy();
  });

  it('shows resources as live nodes that rename, delete, move and copy', async () => {
    const root = await dataObjects.find(await system.root());
    const docsData = await find('/docs');
    const docs = docsData.nodeDelegate as DataNode;
    expect(root.nodeDelegate.canRename()).toBe(false);
    expect(root.nodeDelegate.canDestroy()).toBe(false);
    docs.children.load();
    await vi.waitFor(() => {
      expect(docs.children.nodes().map((n) => n.displayName())).toContain('readme.txt');
    });
    const readme = (await find('/docs/readme.txt')).nodeDelegate as DataNode;
    expect(readme.preferredAction()).toBe('meridian.resources.open');
    expect(readme.actions(true)).toContain('meridian.resources.open');
    expect(docs.actions(true)).toContain('meridian.paste');
    expect(readme.propertySets()[0]?.properties.map((p) => p.id)).toEqual([
      'name',
      'path',
      'mimeType',
      'size',
      'modified',
    ]);
    await readme.setName('intro.txt');
    expect(readme.displayName()).toBe('intro.txt');
    expect(readme.shortDescription()).toBe('/docs/intro.txt');

    const archive = await dataObjects.find(await (await system.root()).createFolder('archive'));
    const archiveNode = archive.nodeDelegate as DataNode;
    archiveNode.children.load();
    expect(archiveNode.canDrop({ nodes: [readme], operation: 'move' })).toBe(true);
    expect(archiveNode.canDrop({ nodes: [docs], operation: 'copy' })).toBe(false);
    expect(readme.canDrop({ nodes: [docs], operation: 'move' })).toBe(false);
    expect(archiveNode.canDrop({ nodes: [], operation: 'move' })).toBe(false);
    await archiveNode.drop({ nodes: [readme], operation: 'move' });
    await archiveNode.drop({ nodes: [readme], operation: 'copy' });
    await archiveNode.drop({ nodes: [readme], operation: 'copy' });
    await vi.waitFor(() => {
      expect(
        archiveNode.children
          .nodes()
          .map((n) => n.displayName())
          .sort(),
      ).toEqual(['intro (2).txt', 'intro (3).txt', 'intro.txt']);
    });
    expect(readme.dataObject.resource.path()).toBe('/archive/intro.txt');
    expect(readme.canCopy() && readme.canCut()).toBe(true);
    expect(archiveNode.canCopy()).toBe(false);
    await readme.destroy();
    expect(readme.isDestroyed()).toBe(true);
    expect(await system.find('/archive/intro.txt')).toBeNull();
    expect(test.inject(NodeClipboard)).toBeTruthy();
  });

  it('creates files from the Other templates and opens them', async () => {
    expect(withExtension(' notes ', 'md')).toBe('notes.md');
    expect(withExtension('a.MD', 'md')).toBe('a.MD');
    expect(withExtension('a')).toBe('a');
    const service = test.inject(WizardService);
    const other = service.categories().find((c) => c.id === 'meridian.other');
    expect(other?.templates.map((t) => t.id)).toEqual(['text', 'json', 'markdown', 'folder']);
    const json = other?.templates[1];
    if (!json) throw new Error('missing');
    const wizard = await service.create(json);
    const running = TestBed.inject(DialogDisplayer).runWizard(wizard);
    const name = await until(fixture, () =>
      document.querySelector<HTMLInputElement>('#mp-file-name'),
    );
    const folder = await until(fixture, () =>
      document.querySelectorAll<HTMLOptionElement>('#mp-file-folder option').length > 1
        ? document.querySelector<HTMLSelectElement>('#mp-file-folder')
        : null,
    );
    name.value = '';
    name.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(document.querySelector('mp-wizard-frame')?.textContent).toContain('Enter a valid name');
    name.value = 'config';
    name.dispatchEvent(new Event('input'));
    folder.value = '/docs';
    folder.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(document.querySelector('mp-file-location-panel output')?.textContent).toBe(
      '/docs/config.json',
    );
    const finish = [...document.querySelectorAll('mp-wizard-frame button')].find(
      (b) => b.textContent.trim() === 'Finish',
    ) as HTMLButtonElement;
    finish.click();
    const created = await running;
    expect(created).toBeInstanceOf(ResourceObject);
    expect(await provider.read('/docs/config.json')).toBe('{\n}\n');
    await until(fixture, () =>
      windows.instances().find((i) => i.context.key === '/docs/config.json'),
    );

    const folderTemplate = other.templates[3];
    if (!folderTemplate) throw new Error('missing');
    const folderWizard = await service.create(folderTemplate);
    const making = TestBed.inject(DialogDisplayer).runWizard(folderWizard);
    await until(fixture, () => document.querySelector('#mp-file-name'));
    await settle(fixture);
    expect(document.querySelector('mp-file-location-panel label')?.textContent).toBe(
      'Folder name:',
    );
    (
      [...document.querySelectorAll('mp-wizard-frame button')].find(
        (b) => b.textContent.trim() === 'Finish',
      ) as HTMLButtonElement
    ).click();
    expect(((await making) as ResourceObject | null)?.isFolder).toBe(true);
  });

  it('shows the Files view', async () => {
    await windows.open('meridian.files');
    const tree = await until(fixture, () => document.querySelector('mp-files-view [role="tree"]'));
    expect(tree.getAttribute('aria-label')).toBe('Files');
  });
});
