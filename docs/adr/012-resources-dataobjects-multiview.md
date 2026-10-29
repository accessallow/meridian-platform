# ADR 012: Resources, DataObjects, MultiView, savables and undo

- **Status:** Accepted
- **Date:** 2026-10-30

## Context

Phase 6 builds the specification's section 7:

- a virtual file system (`ResourceProvider` and `ResourceObject`) with memory and IndexedDB
  providers;
- MIME resolution registered through the layer;
- DataObject factories in `Loaders/<mime>/Factories`, with capabilities in each DataObject's
  lookup;
- MultiView editors whose elements are registered in `Editors/<mime>/MultiView`;
- a global `SavableRegistry` behind Save, Save All and the save prompts;
- per-view undo and redo.

NetBeans builds these on `FileSystem`/`FileObject` with listeners, `DataLoader`s, cookies and
`MultiViewDescription`s. Several mechanisms had to be chosen.

## Decision

### Files

- **The provider is async and path-based.** `ResourceProvider` has `stat`, `list`, `read`,
  `write`, `createFolder`, `delete`, `move`, `setAttributes` and `watch`.
  - Paths are absolute and normalised (`/notes/todo.txt`). Files hold text; binary content is out
    of scope.
  - The interface's TSDoc maps the methods to REST requests for server-backed providers.
- **`MemoryResourceProvider`** keeps entries in a map and can be seeded with files.
- **`StorageResourceProvider`** is the IndexedDB provider. It persists through the platform
  `StorageService` (IndexedDB in applications) rather than opening its own database, because
  only `core/storage` may touch browser storage (CLAUDE.md). It loads everything on first use,
  seeds empty storage with initial files, and writes each change through.
- **`RESOURCE_PROVIDER`** defaults to a `StorageResourceProvider`. Applications provide their
  own; CRM Studio seeds a few sample files.
- **`ResourceSystem`** keeps one live `ResourceObject` per path, so handles compare with `===`.
  - Each handle's signals follow writes, renames, moves and attribute changes: `path`, `name`,
    `extension`, `size`, `modified`, `attributes`, `mimeType`, `valid`, `contentVersion` and
    `childrenVersion`.
  - Moves re-key the cached handles synchronously, so a handle's path is right as soon as
    `rename()` resolves.
  - Deleting a resource invalidates its handle and every handle below it.

### MIME types

- **Registration.** `registerMimeTypes()` adds entries to `MIMEResolvers`. A name matches a
  type by full-name suffix first (`.customer.json`), then by extension, in position order.
- **The MIME chain** generalises a type: `text/x-customer+json` gives `application/json`, then
  `text/plain`. DataObject factories and MultiView elements are looked up along it, so a custom
  JSON type gets the JSON and text editors unless it overrides them. This replaces NetBeans'
  MIME inheritance in `Editors/`.

### DataObjects

- **Factories.** `Loaders/<mime>/Factories` entries are lazy factory functions. Each runs in
  its module's injection context and returns a DataObject or `null` (to let the next try).
  The default is a plain `DataObject`. `DataObjects.find()` caches one per resource.
- **One model per file.** A `DataObject` holds the file's text: `load()`, `setText()` (which
  marks it modified), `save()` and `revert()`. Every MultiView element shares it, which is
  "elements share the DataObject".
  - It follows external changes while it is unmodified.
  - It closes its editor when the file is deleted.
- **The lookup** carries the DataObject, `Openable`, `Editable`, `Closable`, `Renameable` and
  the node delegate. `Savable` is present only while the DataObject is modified, as with the
  NetBeans `SaveCookie`. The capabilities are `capability()` tokens.
- **`DataNode`** is the node delegate.
  - It follows the resource's name and shows the MIME type's icon.
  - A folder's children are a `ChildFactory` that streams new lists on changes.
  - It offers Open (preferred), Cut, Copy, Paste, Delete, Rename and `Loaders/<mime>/Actions`.
  - Its properties show the resource's details. Folders accept moved or copied files, and
    copies get free names (`a (2).txt`).

### MultiView

- **One document view.** `meridian.document` is a non-singleton editor-mode view keyed by the
  file path, so it restores after a reload.
  - It shows the elements of the file's MIME chain as a tablist. Each id is taken from its most
    specific registration, and elements are ordered by position.
  - Visited elements stay alive (hidden) when another is selected.
- **Elements** `inject(MultiViewElementContext)`. It holds the shared DataObject, the element's
  own `UndoRedoManager` and its toolbar (a signal of buttons shown while it is selected).
  The editor sets `ViewContext.undoRedo` to the selected element's manager, so Undo and Redo
  are per element and per view.
- **The view follows the DataObject.** Its tab shows the file name, path, icon and modified
  marker. The view's lookup is the DataObject's, and its activated node is the node delegate.
  Its action map handles Save. `canClose` asks Save, Discard or Cancel.
- **Source element.** The built-in Source element is a text area registered for `text/plain`,
  so it covers every text type through the chain.
  - Typing within a second merges into one undo edit (`TextEdit.merge`).
  - JSON types get Format JSON.
  - A code editor component can replace it by registering `source` for a more specific type.

### Saving

- **`SavableRegistry`** lists the modified savables.
  - It installs Save and Save All in the `GlobalActionMap`. Save saves the savables in the global
    context; the active editor's action map takes precedence.
  - `prompt()` asks Save, Discard or Cancel for one or several files.
  - It is registered as an `ExitGuard` service, so File › Exit asks first and closing the tab
    with unsaved changes shows the browser's prompt.
  - A failed save is rethrown after every savable was tried.

### Undo

- **`UndoRedoManager`** implements the window system's `UndoRedo`:
  - limits (100 by default);
  - compound edits (`compound()` or `beginCompound`/`endCompound`);
  - merging through `UndoableEdit.merge`, and `seal()` to stop merging;
  - labels and a `history` signal for History elements.
  - Edits recorded while an undo or redo is applied are ignored, so the same code path can apply
    and record changes.

### Files view and templates

- **The Files view** (`meridian.files`, explorer mode) shows the root folder's node tree.
- **New… › Other** gains Empty Text File, JSON File, Markdown File and Folder.
  - They use `fileTemplate()`, a reusable factory with a Name and Location panel. Its folder
    defaults to the selection.
  - Each template creates the file and opens it.
- `meridian.resources` depends on `dialogs` (prompts and templates), `explorer` (Files view) and
  `ui`, in addition to the declared core, actions, nodes and windows. ADR 003's table is updated.

## Consequences

- Undo history is per element and in memory. It is lost when the editor closes, and Undo after
  Save does not return to "unmodified".
- An editor's key is the path when it was opened. After a rename the open editor follows (it
  holds the DataObject), but a restored layout after the rename cannot find the old path and
  shows "no longer exists".
- Files are text. Binary content would need a `Blob` API on the provider.
- The whole storage-backed file system loads at first use, which suits workspaces of hundreds of
  files, not of hundreds of thousands.
