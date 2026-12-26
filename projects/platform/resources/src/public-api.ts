/*
 * Public API surface of @meridian/resources.
 */

export { resourcesModule } from './lib/resources-module';
export { openAction } from './lib/resources-actions';
import type { FileTemplateOptions } from './lib/file-templates';

export {
  baseName,
  checkName,
  isWithin,
  joinPath,
  MemoryResourceProvider,
  normalizePath,
  parentPath,
  StorageResourceProvider,
  type ResourceEntry,
  type ResourceEvent,
  type ResourceProvider,
} from './lib/resource-provider';
export { RESOURCE_PROVIDER, ResourceObject, ResourceSystem } from './lib/resource-system';
export {
  MIME_FOLDER,
  mimeChain,
  MimeRegistry,
  registerMimeTypes,
  UNKNOWN_MIME_TYPE,
  type MimeType,
  type MimeTypeRegistration,
} from './lib/mime';
export { Closable, Editable, Openable, Renameable, Savable } from './lib/capabilities';
export {
  DataNode,
  DataObject,
  DataObjects,
  DOCUMENT_VIEW_ID,
  loaderFolder,
  OPEN_ACTION_ID,
  registerDataObjectFactory,
  type DataObjectFactory,
} from './lib/data-object';
export {
  MultiViewElementContext,
  multiViewFolder,
  registerMultiViewElements,
  type ElementToolbarItem,
  type MultiViewElementRegistration,
} from './lib/multiview';
export { SavableRegistry, type SaveChoice } from './lib/savable-registry';
export {
  UndoRedoManager,
  type HistoryEntry,
  type UndoableEdit,
  type UndoRedoOptions,
} from './lib/undo-redo';
export { TextEdit } from './lib/text-edit';
export {
  highlightingFolder,
  registerHighlighters,
  type HighlighterRegistration,
  type Token,
  type Tokenizer,
  type TokenKind,
} from './lib/syntax';

/** Loads the built-in Source element, to register it for another MIME type or under another name. */
export const textSourceElement = () =>
  import('./lib/text-source-element').then((m) => m.TextSourceElement);
/** The wizard of a template that creates a file: for `registerTemplates({ wizard })`. */
export const fileTemplateWizard = (options: FileTemplateOptions) =>
  import('./lib/file-templates').then((m) => m.fileTemplate(options));
export type { FileTemplateOptions } from './lib/file-templates';
