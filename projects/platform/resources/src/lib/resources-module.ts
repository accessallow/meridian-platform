import { DestroyRef, inject } from '@angular/core';
import { GlobalActionMap, registerActions } from '@meridian/actions';
import { defineModule, ExitGuard, GlobalContext, mergeLayers, msg } from '@meridian/core';
import { registerTemplates, templateCategory, TemplateRegistration } from '@meridian/dialogs';
import { registerViews } from '@meridian/windows';
import { DOCUMENT_VIEW_ID, DocumentEditors } from './data-object';
import type { FileTemplateOptions } from './file-templates';
import { registerMimeTypes } from './mime';
import { registerMultiViewElements } from './multiview';
import { openAction } from './resources-actions';
import { SavableRegistry } from './savable-registry';
import { registerHighlighters, Tokenizer } from './syntax';

/** Loads one of the built-in tokenizers. */
function highlighter(name: 'json' | 'xml' | 'markdown'): () => Promise<Tokenizer> {
  return () => import('./highlighters').then((m) => m[name]);
}

/** A template of the Other category whose wizard code loads on first use. */
function fileTemplate(
  id: string,
  displayName: string,
  description: string,
  position: number,
  options: FileTemplateOptions,
): TemplateRegistration {
  return {
    id,
    category: 'meridian.other',
    displayName: msg(displayName),
    description,
    icon: options.folder ? 'folder' : 'file',
    position,
    wizard: () => import('./file-templates').then((m) => m.fileTemplate(options)),
  };
}

/**
 * The `meridian.resources` module: the text, JSON, XML and Markdown MIME types and their syntax
 * colours, the Source element, the MultiView document view, the Files view, the Other templates
 * of File › New…, Save and Save All, and the save prompt on exit.
 */
export const resourcesModule = defineModule({
  id: 'meridian.resources',
  displayName: 'Meridian Resources',
  description: 'Virtual file system, DataObjects, MIME registry, MultiView, savables, undo/redo.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.explorer': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  services: [
    {
      id: 'meridian.resources.savables',
      token: ExitGuard,
      useFactory: (context) => context.injector.get(SavableRegistry),
    },
  ],
  layer: mergeLayers(
    registerActions(openAction),
    registerMimeTypes(
      { mimeType: 'text/plain', extensions: ['txt', 'log'], icon: 'file', position: 9000 },
      { mimeType: 'application/json', extensions: ['json'], icon: 'file', position: 9000 },
      { mimeType: 'application/xml', extensions: ['xml'], icon: 'file', position: 9000 },
      { mimeType: 'text/markdown', extensions: ['md', 'markdown'], icon: 'file', position: 9000 },
    ),
    registerHighlighters(
      { mimeType: 'application/json', tokenizer: highlighter('json') },
      { mimeType: 'application/xml', tokenizer: highlighter('xml') },
      { mimeType: 'text/markdown', tokenizer: highlighter('markdown') },
    ),
    registerMultiViewElements({
      id: 'source',
      mimeType: 'text/plain',
      displayName: msg('meridian.resources.source'),
      position: 1000,
      component: () => import('./text-source-element').then((m) => m.TextSourceElement),
    }),
    registerViews(
      {
        id: DOCUMENT_VIEW_ID,
        component: () => import('./multiview-editor').then((m) => m.MultiViewEditor),
        mode: 'editor',
        displayName: msg('meridian.resources.document'),
        icon: 'file',
        singleton: false,
        menuPath: null,
      },
      {
        id: 'meridian.files',
        component: () => import('./files-view').then((m) => m.FilesView),
        mode: 'explorer',
        displayName: msg('meridian.resources.files'),
        icon: 'folder',
        menuPosition: 230,
      },
    ),
    templateCategory('meridian.other', msg('meridian.resources.other'), 9000),
    registerTemplates(
      fileTemplate('text', 'meridian.resources.textFile', 'An empty text file.', 100, {
        title: 'New Text File',
        name: 'untitled',
        extension: 'txt',
      }),
      fileTemplate(
        'json',
        'meridian.resources.jsonFile',
        'A JSON file with an empty object.',
        200,
        {
          title: 'New JSON File',
          name: 'data',
          extension: 'json',
          content: '{\n}\n',
        },
      ),
      fileTemplate(
        'markdown',
        'meridian.resources.markdownFile',
        'A Markdown document with a heading.',
        300,
        { title: 'New Markdown File', name: 'notes', extension: 'md', content: '# Notes\n' },
      ),
      fileTemplate('folder', 'meridian.resources.folder', 'A folder for files.', 400, {
        title: 'New Folder',
        name: 'folder',
        folder: true,
      }),
    ),
  ),
  activate: () => {
    const remove = inject(SavableRegistry).install(inject(GlobalActionMap), inject(GlobalContext));
    inject(DestroyRef).onDestroy(remove);
    // Binds the document editors of the restored layout to their files as they appear.
    inject(DocumentEditors);
  },
});
