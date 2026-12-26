import { Component, inject, signal } from '@angular/core';
import { ExplorerManager, TreeView } from '@meridian/explorer';
import { DataObjects } from '@meridian/resources';
import { PROCEDURES_FOLDER } from './samples';

/** The Procedures view: the files of the procedures folder. */
@Component({
  selector: 'mc-procedures-view',
  imports: [TreeView],
  providers: [ExplorerManager],
  template: `
    @if (missing()) {
      <p>There is no folder {{ folder }}. Create it in Window › Files.</p>
    } @else {
      <mp-tree-view label="Procedures" />
    }
  `,
  styles: `
    :host {
      display: block;
      block-size: 100%;
    }
    p {
      padding: var(--mp-space-3);
      color: var(--mp-color-text-muted);
    }
  `,
})
export class ProceduresView {
  protected readonly folder = PROCEDURES_FOLDER;
  protected readonly missing = signal(false);

  constructor() {
    const manager = inject(ExplorerManager);
    void inject(DataObjects)
      .findPath(PROCEDURES_FOLDER)
      .then((data) => {
        if (data) manager.setRootContext(data.nodeDelegate);
        else this.missing.set(true);
      });
  }
}
