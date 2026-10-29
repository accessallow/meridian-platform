import { computed, Signal, signal, untracked } from '@angular/core';
import { MessageRef } from '@meridian/core';
import type { UndoRedo } from '@meridian/windows';

/** A change that can be undone and redone: the `UndoableEdit` equivalent. */
export interface UndoableEdit {
  /** Shown as "Undo <label>" and in history lists. */
  readonly label: MessageRef;
  undo(): void;
  redo(): void;
  /**
   * Absorbs `next` into this edit, for example consecutive typing, and returns whether it did.
   * Only the latest edit is asked, and only outside compound edits.
   */
  merge?(next: UndoableEdit): boolean;
}

/** Options of an {@link UndoRedoManager}. */
export interface UndoRedoOptions {
  /** The most edits kept; older ones are dropped. Default 100. */
  readonly limit?: number;
}

/** One entry of {@link UndoRedoManager.history}. */
export interface HistoryEntry {
  readonly label: MessageRef;
  /** `true` for edits that can be undone, `false` for undone edits that can be redone. */
  readonly done: boolean;
}

/** Several edits undone and redone as one. */
class CompoundEdit implements UndoableEdit {
  readonly edits: UndoableEdit[] = [];

  constructor(readonly label: MessageRef) {}

  undo(): void {
    for (const edit of [...this.edits].reverse()) edit.undo();
  }

  redo(): void {
    for (const edit of this.edits) edit.redo();
  }
}

/**
 * Per-view undo and redo: the `UndoRedo.Manager` equivalent. Set it as `ViewContext.undoRedo`, and
 * the global Undo and Redo actions use it while the view is active.
 *
 * Edits made while an edit is undone or redone are ignored, so applying an undo through the same
 * code path that records edits is safe.
 *
 * @example
 * undo.compound('Rename all', () => { for (const c of customers) rename(c); });
 */
export class UndoRedoManager implements UndoRedo {
  private readonly limit: number;
  private readonly done = signal<readonly UndoableEdit[]>([]);
  private readonly undone = signal<readonly UndoableEdit[]>([]);
  private readonly openCompounds: CompoundEdit[] = [];
  private applying = false;
  private sealed = false;

  /** The label of the edit Undo would undo, or `null`. */
  readonly undoLabel: Signal<MessageRef | null> = computed(() => this.done().at(-1)?.label ?? null);
  /** The label of the edit Redo would redo, or `null`. */
  readonly redoLabel: Signal<MessageRef | null> = computed(
    () => this.undone().at(-1)?.label ?? null,
  );
  /** Every kept edit, oldest first: done edits, then undone ones (most recently undone last). */
  readonly history: Signal<readonly HistoryEntry[]> = computed(() => [
    ...this.done().map((e) => ({ label: e.label, done: true })),
    ...[...this.undone()].reverse().map((e) => ({ label: e.label, done: false })),
  ]);

  constructor(options: UndoRedoOptions = {}) {
    this.limit = Math.max(1, options.limit ?? 100);
  }

  /** Whether an undo or redo is being applied. */
  get isApplying(): boolean {
    return this.applying;
  }

  canUndo(): boolean {
    return this.done().length > 0;
  }

  canRedo(): boolean {
    return this.undone().length > 0;
  }

  /** Records `edit`. Clears what could be redone. Ignored while undoing or redoing. */
  addEdit(edit: UndoableEdit): void {
    if (this.applying) return;
    const compound = this.openCompounds.at(-1);
    if (compound) {
      compound.edits.push(edit);
      return;
    }
    untracked(() => {
      const last = this.done().at(-1);
      if (!this.sealed && last?.merge?.(edit)) {
        this.undone.set([]);
        return;
      }
      this.sealed = false;
      this.done.update((edits) => [...edits, edit].slice(-this.limit));
      this.undone.set([]);
    });
  }

  /** Starts grouping edits into one, until the matching {@link endCompound}. */
  beginCompound(label: MessageRef): void {
    this.openCompounds.push(new CompoundEdit(label));
  }

  /** Ends the innermost compound edit and records it if it holds any edits. */
  endCompound(): void {
    const compound = this.openCompounds.pop();
    if (compound && compound.edits.length > 0) {
      this.sealed = true;
      this.addEdit(compound);
      this.sealed = true;
    }
  }

  /** Runs `work`, recording the edits it makes as one compound edit. */
  compound<T>(label: MessageRef, work: () => T): T {
    this.beginCompound(label);
    try {
      return work();
    } finally {
      this.endCompound();
    }
  }

  /** Stops the latest edit from absorbing the next one, for example after a save. */
  seal(): void {
    this.sealed = true;
  }

  undo(): void {
    const edit = untracked(this.done).at(-1);
    if (!edit) return;
    this.apply(() => {
      edit.undo();
    });
    this.done.update((edits) => edits.slice(0, -1));
    this.undone.update((edits) => [...edits, edit]);
    this.sealed = true;
  }

  redo(): void {
    const edit = untracked(this.undone).at(-1);
    if (!edit) return;
    this.apply(() => {
      edit.redo();
    });
    this.undone.update((edits) => edits.slice(0, -1));
    this.done.update((edits) => [...edits, edit]);
    this.sealed = true;
  }

  /** Forgets every edit. */
  discardAllEdits(): void {
    this.done.set([]);
    this.undone.set([]);
    this.openCompounds.length = 0;
  }

  private apply(work: () => void): void {
    this.applying = true;
    try {
      work();
    } finally {
      this.applying = false;
    }
  }
}
