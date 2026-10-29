import { Component, inject } from '@angular/core';
import { I18nService, msg } from '@meridian/core';
import { ExplorerManager, TreeView } from '@meridian/explorer';
import { DataObjects } from './data-object';
import { ResourceSystem } from './resource-system';

/** The Files view: an explorer of every resource, from the root folder. */
@Component({
  selector: 'mp-files-view',
  imports: [TreeView],
  providers: [ExplorerManager],
  template: `<mp-tree-view [label]="label" />`,
  styles: ':host { display: block; block-size: 100%; }',
})
export class FilesView {
  protected readonly label = inject(I18nService).format(msg('meridian.resources.files'));

  constructor() {
    const manager = inject(ExplorerManager);
    const dataObjects = inject(DataObjects);
    void inject(ResourceSystem)
      .root()
      .then((root) => dataObjects.find(root))
      .then((data) => {
        manager.setRootContext(data.nodeDelegate);
      });
  }
}
