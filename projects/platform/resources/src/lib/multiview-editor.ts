import { NgComponentOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  Injector,
  signal,
  Signal,
  Type,
  untracked,
  WritableSignal,
} from '@angular/core';
import { CallbackKeys } from '@meridian/actions';
import {
  ContributionRegistry,
  I18nService,
  MessageRef,
  ModuleManager,
  msg,
  ResolvedEntry,
} from '@meridian/core';
import { IconButton } from '@meridian/ui';
import { ViewContext, ViewLifecycle } from '@meridian/windows';
import { DataObject, DataObjects, DocumentEditors } from './data-object';
import { mimeChain } from './mime';
import { ElementToolbarItem, MultiViewElementContext, multiViewFolder } from './multiview';
import { SavableRegistry } from './savable-registry';
import { UndoRedoManager } from './undo-redo';

class ElementContext extends MultiViewElementContext {
  readonly undoRedo = new UndoRedoManager();
  readonly toolbar: WritableSignal<readonly ElementToolbarItem[]> = signal([]);

  constructor(
    readonly elementId: string,
    readonly dataObject: DataObject,
    readonly selected: Signal<boolean>,
  ) {
    super();
  }
}

interface LoadedElement {
  readonly id: string;
  readonly component: Type<unknown>;
  readonly injector: Injector;
  readonly context: ElementContext;
}

/** The elements of a MIME type: along its chain, the most specific registration of each id. */
function elementsFor(registry: ContributionRegistry, mimeType: string): readonly ResolvedEntry[] {
  const seen = new Set<string>();
  const found: { entry: ResolvedEntry; order: number }[] = [];
  mimeChain(mimeType).forEach((type, depth) => {
    for (const entry of registry.folder(multiViewFolder(type)).entries()) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      found.push({ entry, order: depth });
    }
  });
  return found
    .sort(
      (a, b) =>
        (a.entry.position ?? Infinity) - (b.entry.position ?? Infinity) || a.order - b.order,
    )
    .map((f) => f.entry);
}

/**
 * The MultiView editor: one editor-mode view per file, with switchable elements registered in
 * `Editors/<mime>/MultiView` (and the more general types of the MIME chain). Elements share the
 * DataObject; each has its own toolbar and its own undo and redo, which Undo and Redo use while
 * it is selected. The tab shows the file name and the modified marker, Save saves, and closing
 * with unsaved changes asks Save, Discard or Cancel.
 */
@Component({
  selector: 'mp-multiview-editor',
  imports: [NgComponentOutlet, IconButton],
  template: `
    @if (problem(); as text) {
      <p class="problem" role="alert">{{ text }}</p>
    } @else if (dataObject(); as data) {
      <div class="bar">
        <div class="elements" role="tablist" [attr.aria-label]="tabsLabel()">
          @for (element of elements(); track element.id; let i = $index) {
            <button
              type="button"
              role="tab"
              class="element"
              [id]="id + '-tab-' + element.id"
              [attr.aria-selected]="element.id === current()?.id"
              [attr.aria-controls]="id + '-panel-' + element.id"
              [tabindex]="element.id === current()?.id ? 0 : -1"
              (click)="select(element.id)"
              (keydown)="onTabKey($event, i)"
            >
              {{ label(element) }}
            </button>
          }
        </div>
        <div class="tools" role="toolbar" [attr.aria-label]="toolsLabel()">
          @for (item of toolbar(); track item.id) {
            <button
              mpIconButton
              type="button"
              [icon]="item.icon"
              [label]="format(item.label)"
              [pressed]="item.pressed ? item.pressed() : null"
              [disabled]="item.enabled ? !item.enabled() : false"
              (click)="item.run()"
            ></button>
          }
        </div>
      </div>
      @for (element of loaded(); track element.id) {
        <div
          class="panel"
          role="tabpanel"
          [id]="id + '-panel-' + element.id"
          [attr.aria-labelledby]="id + '-tab-' + element.id"
          [hidden]="element.id !== current()?.id"
        >
          <ng-container *ngComponentOutlet="element.component; injector: element.injector" />
        </div>
      } @empty {
        @if (elements().length === 0) {
          <p class="problem">{{ noEditor(data) }}</p>
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      min-block-size: 0;
      background: var(--mp-color-surface);
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--mp-space-3);
      min-block-size: calc(var(--mp-control-height) + 4px);
      padding-inline: var(--mp-space-2);
      background: var(--mp-color-chrome);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .elements,
    .tools {
      display: flex;
    }
    .element {
      padding: var(--mp-space-1) var(--mp-space-3);
      font: inherit;
      color: var(--mp-color-text-muted);
      background: transparent;
      border: 0;
      border-block-end: 2px solid transparent;
    }
    .element[aria-selected='true'] {
      color: var(--mp-color-text);
      border-block-end-color: var(--mp-color-accent);
    }
    .panel {
      flex: 1;
      min-block-size: 0;
      overflow: auto;
    }
    .panel[hidden] {
      display: none;
    }
    .problem {
      margin: var(--mp-space-4);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class MultiViewEditor implements ViewLifecycle {
  private readonly view = inject(ViewContext);
  private readonly dataObjects = inject(DataObjects);
  private readonly editors = inject(DocumentEditors);
  private readonly registry = inject(ContributionRegistry);
  private readonly modules = inject(ModuleManager);
  private readonly savables = inject(SavableRegistry);
  private readonly i18n = inject(I18nService);
  private readonly injector = inject(Injector);
  private static nextId = 0;
  private readonly loadedElements = signal<readonly LoadedElement[]>([]);
  private readonly requested = signal<string | null>(null);
  private readonly failure = signal<string | null>(null);

  protected readonly id = `mp-multiview-${String(++MultiViewEditor.nextId)}`;
  /** The DataObject being edited, once found. */
  readonly dataObject = signal<DataObject | null>(null);
  protected readonly loaded = this.loadedElements.asReadonly();

  /** The elements for the file's type, in order. */
  readonly elements: Signal<readonly ResolvedEntry[]> = computed(() => {
    const data = this.dataObject();
    return data ? elementsFor(this.registry, data.resource.mimeType()) : [];
  });

  /** The selected element: the requested one if it exists, else the first. */
  readonly current = computed(() => {
    const elements = this.elements();
    return elements.find((e) => e.id === this.requested()) ?? elements[0] ?? null;
  });

  protected readonly toolbar = computed(() => {
    const id = this.current()?.id;
    return (
      this.loadedElements()
        .find((e) => e.id === id)
        ?.context.toolbar() ?? []
    );
  });

  protected readonly problem = computed(() => this.failure());
  protected readonly tabsLabel = computed(() =>
    this.i18n.format(
      msg('meridian.resources.views', { name: this.dataObject()?.displayName() ?? '' }),
    ),
  );
  protected readonly toolsLabel = computed(() =>
    this.i18n.format(
      msg('meridian.resources.tools', { name: this.dataObject()?.displayName() ?? '' }),
    ),
  );

  /** The file's path when the layout was saved; it changes when the file is renamed or moved. */
  private restoredPath: string | null = null;

  constructor() {
    effect(() => {
      const element = this.current();
      const data = this.dataObject();
      if (!element || !data) return;
      untracked(() => {
        void this.load(element, data);
      });
    });
    effect(() => {
      const id = this.current()?.id;
      const loaded = this.loadedElements().find((e) => e.id === id);
      this.view.undoRedo.set(loaded?.context.undoRedo ?? null);
    });
    effect(() => {
      const data = this.dataObject();
      const element = data?.elementRequest();
      if (!data || element == null) return;
      untracked(() => {
        this.select(element);
        data.elementRequest.set(null);
      });
    });
    effect(() => {
      if (this.dataObject()?.resource.valid() === false) void this.view.close();
    });
  }

  /** Selects an element by id. */
  select(id: string): void {
    this.requested.set(id);
  }

  canClose(): Promise<boolean> {
    const data = untracked(this.dataObject);
    if (!data || !untracked(data.modified)) return Promise.resolve(true);
    return this.savables.prompt([data.savable]).then((choice) => choice !== 'cancel');
  }

  /** Runs after `restoreState`, so that a restored path wins over the view's key. */
  onViewOpened(): void {
    void this.findDataObject();
  }

  serializeState(): unknown {
    const data = untracked(this.dataObject);
    return {
      element: untracked(this.current)?.id ?? null,
      path: data ? untracked(data.resource.path) : this.restoredPath,
    };
  }

  restoreState(state: unknown): void {
    const { element, path } = (state ?? {}) as { element?: unknown; path?: unknown };
    if (typeof element === 'string') this.requested.set(element);
    if (typeof path === 'string') this.restoredPath = path;
  }

  protected label(element: ResolvedEntry): string {
    return this.format((element.attrs['displayName'] as MessageRef | undefined) ?? element.id);
  }

  protected format(ref: MessageRef): string {
    return this.i18n.format(ref);
  }

  protected noEditor(data: DataObject): string {
    return this.i18n.format(msg('meridian.resources.noEditor', { type: data.resource.mimeType() }));
  }

  protected onTabKey(event: KeyboardEvent, index: number): void {
    const elements = untracked(this.elements);
    const keys: Record<string, number> = {
      ArrowRight: (index + 1) % elements.length,
      ArrowLeft: (index - 1 + elements.length) % elements.length,
      Home: 0,
      End: elements.length - 1,
    };
    const target = keys[event.key];
    const element = target === undefined ? undefined : elements[target];
    if (!element) return;
    event.preventDefault();
    this.select(element.id);
    const tabs = (event.currentTarget as HTMLElement).parentElement;
    afterNextRender(
      () => {
        tabs?.querySelectorAll<HTMLElement>('[role="tab"]')[target ?? 0]?.focus();
      },
      { injector: this.injector },
    );
  }

  private async findDataObject(): Promise<void> {
    try {
      const input = this.view.input;
      const path = this.restoredPath ?? this.view.key;
      // An editor restored with the layout may already be bound to its file, which may have
      // moved since.
      const bound = this.editors.owners.get(this.view.instanceId);
      const data =
        input instanceof DataObject
          ? input
          : (bound ?? (path ? await this.dataObjects.findPath(path) : null));
      if (!data) {
        this.failure.set(this.i18n.format(msg('meridian.resources.missing', { path: path ?? '' })));
        return;
      }
      data.attachEditor(this.view.instanceId);
      this.view.setLookup(data.lookup);
      this.view.activatedNodes.set([data.nodeDelegate]);
      this.view.actionMap.set(CallbackKeys.save, {
        enabled: () => data.modified(),
        perform: () => data.save(),
      });
      this.dataObject.set(data);
      await data.load();
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async load(entry: ResolvedEntry, data: DataObject): Promise<void> {
    if (untracked(this.loadedElements).some((e) => e.id === entry.id)) return;
    const component = (await entry.instance()) as Type<unknown>;
    if (untracked(this.loadedElements).some((e) => e.id === entry.id)) return;
    const selected = computed(() => this.current()?.id === entry.id);
    const context = new ElementContext(entry.id, data, selected);
    const injector = Injector.create({
      providers: [
        { provide: MultiViewElementContext, useValue: context },
        { provide: ViewContext, useValue: this.view },
      ],
      parent: this.modules.injectorFor(entry),
    });
    this.loadedElements.update((all) => [...all, { id: entry.id, component, injector, context }]);
  }
}
