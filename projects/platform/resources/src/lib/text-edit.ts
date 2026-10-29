import { DataObject } from './data-object';
import { UndoableEdit } from './undo-redo';

/** Consecutive typing within this time is one undoable edit. */
const MERGE_MS = 1000;

/** An edit of the text: typing (merged while it continues) or a whole-text change. */
export class TextEdit implements UndoableEdit {
  private time = Date.now();

  constructor(
    private readonly data: DataObject,
    readonly label: string,
    private readonly before: string,
    private after: string,
    private readonly mergeable = true,
  ) {}

  undo(): void {
    this.data.setText(this.before);
  }

  redo(): void {
    this.data.setText(this.after);
  }

  merge(next: UndoableEdit): boolean {
    if (!(next instanceof TextEdit) || !this.mergeable || !next.mergeable) return false;
    if (next.time - this.time > MERGE_MS || next.before !== this.after) return false;
    this.after = next.after;
    this.time = next.time;
    return true;
  }
}
