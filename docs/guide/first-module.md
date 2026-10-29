# Your first module

This tutorial builds a small **Notes** module: a view listing notes, an action that adds one,
and a service other modules can use. It follows the NetBeans "your first module" path, with the
Meridian equivalents.

## 1. Create the library

A module is a library with its own `package.json`. Follow "Adding a platform library" in
`CLAUDE.md`, or copy an existing CRM library (`projects/crm/navigator` is small). Declare every
workspace package you import:

```json
{
  "name": "@acme/notes",
  "version": "0.1.0",
  "peerDependencies": {
    "@meridian/core": "^0.1.0",
    "@meridian/actions": "^0.1.0",
    "@meridian/windows": "^0.1.0"
  }
}
```

## 2. Define a capability

Modules share objects through **Lookup**, keyed by capability tokens. Put the interface and its
token where consumers can import it without depending on the implementation (an API module, like
`crm.model`):

```ts
import { Signal } from '@angular/core';
import { capability } from '@meridian/core';

export interface NoteStore {
  readonly notes: Signal<readonly string[]>;
  add(note: string): void;
}
export const NoteStore = capability<NoteStore>('acme.NoteStore');
```

## 3. Implement it as a service

```ts
import { signal } from '@angular/core';

export class MemoryNoteStore implements NoteStore {
  private readonly all = signal<readonly string[]>([]);
  readonly notes = this.all.asReadonly();
  add(note: string): void {
    this.all.update((notes) => [...notes, note]);
  }
}
```

## 4. Add a view

```ts
import { Component } from '@angular/core';
import { lookupSignal } from '@meridian/core';

@Component({
  selector: 'acme-notes-view',
  template: `
    <ul>
      @for (note of store()?.notes() ?? []; track $index) {
        <li>{{ note }}</li>
      }
    </ul>
  `,
})
export class NotesView {
  protected readonly store = lookupSignal(NoteStore);
}
```

`lookupSignal` is live: if another module supersedes the store, the view follows.

## 5. Add an action

```ts
import { defineAction } from '@meridian/actions';
import { injectLookup } from '@meridian/core';

export const addNoteAction = defineAction({
  id: 'acme.notes.add',
  category: 'Edit',
  displayName: 'Add &Note',
  icon: 'plus',
  keybinding: 'Ctrl+Alt+M',
  references: [{ path: 'Menu/Edit', position: 900 }],
  perform: () => injectLookup(NoteStore).add(`Note ${new Date().toLocaleTimeString()}`),
});
```

## 6. Describe the module

```ts
import { defineModule, mergeLayers } from '@meridian/core';
import { registerActions } from '@meridian/actions';
import { registerViews } from '@meridian/windows';

export const notesModule = defineModule({
  id: 'acme.notes',
  displayName: 'Notes',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
  services: [{ id: 'acme.notes.store', token: NoteStore, useClass: MemoryNoteStore }],
  layer: mergeLayers(
    registerActions(addNoteAction),
    registerViews({
      id: 'acme.notes',
      component: () => import('./notes-view').then((m) => m.NotesView),
      mode: 'explorer',
      displayName: 'Notes',
      icon: 'file',
      openAtStartup: true,
    }),
  ),
});
```

- The **layer** is plain data plus lazy `import()`s: the view's code loads only when the view
  is shown.
- `dependencies` must match `package.json`; a unit test checks it with
  `expectDescriptorMatchesPackage`.

## 7. Install it and test it

Add `notesModule` to the `modules` of `bootstrapMeridian`. For unit tests, boot a headless
platform with exactly the modules you need:

```ts
const test = await createTestPlatform({
  modules: [coreModule, uiModule, actionsModule, windowsModule, notesModule],
  providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
});
await test.inject(ActionService).perform('acme.notes.add');
expect(test.lookup.lookup(NoteStore)?.notes()).toHaveLength(1);
```

## Where to go next

- Selection and context-aware actions: [Lookup in depth](lookup.md), [Actions](actions.md).
- Trees, tables and properties: [Nodes and explorer](nodes-and-explorer.md).
- Documents with Save and Undo: ADR 012 and `projects/crm/editor`.
