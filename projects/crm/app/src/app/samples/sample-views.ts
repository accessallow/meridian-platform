import { Component, inject } from '@angular/core';
import { ExplorerManager, OutlineColumn, OutlineView, TreeView } from '@meridian/explorer';
import { sampleData } from './sample-nodes';

/** The sample data as a tree, in the explorer mode. */
@Component({
  selector: 'crm-sample-explorer',
  imports: [TreeView],
  providers: [ExplorerManager],
  template: `<mp-tree-view label="Sample data" />`,
  styles: ':host { display: block; block-size: 100%; }',
})
export class SampleExplorerView {
  constructor() {
    inject(ExplorerManager).setRootContext(sampleData().root);
  }
}

const COLUMNS: readonly OutlineColumn[] = [
  { id: 'industry', displayName: 'Industry' },
  { id: 'revenue', displayName: 'Revenue' },
  { id: 'active', displayName: 'Active', width: '6em' },
  { id: 'since', displayName: 'Customer since' },
];

/** The sample accounts as a sortable table, in the editor area. */
@Component({
  selector: 'crm-sample-table',
  imports: [OutlineView],
  providers: [ExplorerManager],
  template: `<mp-outline-view label="Accounts" [columns]="columns" [rootVisible]="false" />`,
  styles: ':host { display: block; block-size: 100%; }',
})
export class SampleTableView {
  protected readonly columns = COLUMNS;

  constructor() {
    inject(ExplorerManager).setRootContext(sampleData().accounts);
  }
}
