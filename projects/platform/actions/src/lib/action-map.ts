import { Injectable, signal } from '@angular/core';

/** What a view does for a callback action key. */
export interface ActionHandler {
  perform(): void | Promise<void>;
  /** Whether the handler can run now. Reads signals to stay live. Default: always. */
  enabled?(): boolean;
}

/**
 * Handlers for callback actions, by key (`'delete'`, `'copy'`…). A view puts its ActionMap in its
 * lookup; while the view is active, the global Delete menu item, toolbar button and shortcut call
 * the view's handler. The {@link GlobalActionMap} handles keys no view handles.
 */
export class ActionMap {
  private readonly handlers = signal<ReadonlyMap<string, ActionHandler>>(new Map());

  /** Sets the handler for `key`. Returns a function that removes it again. */
  set(key: string, handler: ActionHandler): () => void {
    this.handlers.update((handlers) => new Map(handlers).set(key, handler));
    return () => {
      if (this.handlers().get(key) === handler) this.remove(key);
    };
  }

  remove(key: string): void {
    this.handlers.update((handlers) => {
      const next = new Map(handlers);
      next.delete(key);
      return next;
    });
  }

  /** The handler for `key`, or `null`. Reads signals. */
  get(key: string): ActionHandler | null {
    return this.handlers().get(key) ?? null;
  }

  /** The keys with a handler. */
  keys(): readonly string[] {
    return [...this.handlers().keys()];
  }
}

/** Application-wide fallback handlers, used when the active view does not handle a key. */
@Injectable()
export class GlobalActionMap extends ActionMap {}
