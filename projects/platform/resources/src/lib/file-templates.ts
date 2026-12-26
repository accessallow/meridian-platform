import { Component, inject, input, signal, untracked, WritableSignal } from '@angular/core';
import { GlobalContext, MessageRef, msg } from '@meridian/core';
import { WizardDescriptor, WizardFactory } from '@meridian/dialogs';
import { DataObject, DataObjects } from './data-object';
import { checkName, joinPath } from './resource-provider';
import { ResourceObject, ResourceSystem } from './resource-system';

/** What a file template creates. */
export interface FileTemplateOptions {
  readonly title: MessageRef;
  /** The default name, without the extension. */
  readonly name: string;
  /** Added to the name unless it already ends with it: `'json'`. */
  readonly extension?: string;
  /** The new file's text. */
  readonly content?: string;
  /** The folder to start with when no file or folder is selected. Default: the root. */
  readonly location?: string;
  /** Create a folder instead of a file. */
  readonly folder?: boolean;
}

/** Every folder path below `folder`, depth first. */
async function folderPaths(folder: ResourceObject): Promise<string[]> {
  const paths = [untracked(folder.path)];
  for (const child of await folder.children()) {
    if (child.isFolder) paths.push(...(await folderPaths(child)));
  }
  return paths;
}

/** The final file name: `name` plus the extension if it is missing. */
export function withExtension(name: string, extension?: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  if (!extension || trimmed.toLowerCase().endsWith(`.${extension.toLowerCase()}`)) return trimmed;
  return `${trimmed}.${extension}`;
}

/** The Name and Location panel of the file templates. */
@Component({
  selector: 'mp-file-location-panel',
  template: `
    <label for="mp-file-name">{{ folderMode() ? 'Folder name:' : 'File name:' }}</label>
    <input id="mp-file-name" type="text" [value]="name()()" (input)="setName($event)" />
    <label for="mp-file-folder">Folder:</label>
    <select id="mp-file-folder" (change)="setFolder($event)">
      @for (path of folders()(); track path) {
        <option [value]="path" [selected]="path === folder()()">{{ path }}</option>
      }
    </select>
    <span>Created as:</span>
    <output>{{ preview() }}</output>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: max-content minmax(0, 320px);
      align-items: center;
      gap: var(--mp-space-3) var(--mp-space-4);
    }
    input,
    select {
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    output {
      font-family: var(--mp-font-family-mono);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class FileLocationPanel {
  readonly name = input.required<WritableSignal<string>>();
  readonly folder = input.required<WritableSignal<string>>();
  readonly folders = input.required<WritableSignal<readonly string[]>>();
  readonly extension = input<string | undefined>(undefined);
  readonly folderMode = input(false);

  protected preview(): string {
    return joinPath(this.folder()(), withExtension(this.name()() || '…', this.extension()));
  }

  protected setName(event: Event): void {
    this.name().set((event.target as HTMLInputElement).value);
  }

  protected setFolder(event: Event): void {
    this.folder().set((event.target as HTMLSelectElement).value);
  }
}

/**
 * A New… template factory that creates a file (or folder) from a name and a folder, then opens
 * the file. The folder defaults to the one selected in the global context.
 *
 * @example
 * registerTemplates({ id: 'json', category: 'meridian.other', displayName: 'JSON File',
 *   wizard: () => fileTemplate({ title: 'New JSON File', name: 'data', extension: 'json', content: '{}' }) })
 */
export function fileTemplate(options: FileTemplateOptions): WizardFactory {
  return () => {
    const system = inject(ResourceSystem);
    const dataObjects = inject(DataObjects);
    const selected = inject(GlobalContext).lookup.lookup(DataObject)?.resource ?? null;
    const name = signal(options.name);
    const start = selected
      ? selected.isFolder
        ? untracked(selected.path)
        : untracked(selected.path).replace(/\/[^/]*$/, '') || '/'
      : (options.location ?? '/');
    const folder = signal(start);
    const folders = signal<readonly string[]>([start]);
    void system
      .root()
      .then(folderPaths)
      .then((paths) => {
        folders.set(paths);
      });
    return new WizardDescriptor<ResourceObject>({
      title: options.title,
      panels: () => [
        {
          id: 'meridian.resources.location',
          title: msg('meridian.resources.nameAndLocation'),
          component: () => FileLocationPanel,
          inputs: {
            name,
            folder,
            folders,
            extension: options.extension,
            folderMode: options.folder ?? false,
          },
          validate: () => {
            try {
              checkName(withExtension(name(), options.extension));
              return null;
            } catch {
              return msg('meridian.resources.invalidName');
            }
          },
        },
      ],
      finish: async () => {
        const parent = await system.find(folder());
        if (!parent?.isFolder) throw new Error(`${folder()} is not a folder.`);
        const fileName = withExtension(name(), options.extension);
        const created = options.folder
          ? await parent.createFolder(fileName)
          : await parent.createFile(fileName, options.content ?? '');
        if (!options.folder) await (await dataObjects.find(created)).open();
        return created;
      },
    });
  };
}
