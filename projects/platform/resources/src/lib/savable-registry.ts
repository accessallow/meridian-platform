import { computed, inject, Injectable, Signal, signal, untracked } from '@angular/core';
import { CallbackKeys, GlobalActionMap } from '@meridian/actions';
import { ExitGuard, GlobalContext, I18nService, msg } from '@meridian/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { Savable } from './capabilities';

/** What the user chose in a save prompt. */
export type SaveChoice = 'save' | 'discard' | 'cancel';

/**
 * Every unsaved change in the application: the global `Savable` registry. It drives Save All,
 * the save prompt on exit (as an {@link ExitGuard}) and the browser's "Leave site?" prompt.
 * DataObjects register their `Savable` while they are modified.
 */
@Injectable({ providedIn: 'root' })
export class SavableRegistry implements ExitGuard {
  private readonly dialogs = inject(DialogDisplayer);
  private readonly i18n = inject(I18nService);
  private readonly all = signal<readonly Savable[]>([]);

  /** The unsaved changes, in the order they were made. */
  readonly savables: Signal<readonly Savable[]> = this.all.asReadonly();
  /** Whether anything is unsaved. */
  readonly hasChanges: Signal<boolean> = computed(() => this.all().length > 0);

  register(savable: Savable): void {
    untracked(() => {
      if (!this.all().includes(savable)) this.all.update((all) => [...all, savable]);
    });
  }

  unregister(savable: Savable): void {
    untracked(() => {
      this.all.update((all) => all.filter((s) => s !== savable));
    });
  }

  /** Saves everything, trying every savable even if some fail; then rethrows the first error. */
  async saveAll(): Promise<void> {
    await saveEach(untracked(this.all));
  }

  /**
   * Asks whether to save `savables`: Save (saves them), Discard (throws the changes away) or
   * Cancel. Resolves with the choice; a failed save counts as `'cancel'` and is rethrown.
   */
  async prompt(savables: readonly Savable[]): Promise<SaveChoice> {
    if (savables.length === 0) return 'discard';
    const [first] = savables;
    const names = savables.map((s) => untracked(s.displayName));
    const message =
      savables.length === 1 && first
        ? msg('meridian.resources.saveOne', { name: names[0] })
        : msg('meridian.resources.saveMany', { count: savables.length, names: names.join('\n') });
    const answer = await this.dialogs.notify(
      new NotifyDescriptor.Confirmation(this.i18n.format(message), {
        title: msg('meridian.resources.saveTitle'),
        options: [
          { id: 'save', label: msg('meridian.resources.save'), primary: true },
          { id: 'discard', label: msg('meridian.resources.discard') },
          { id: 'cancel', label: msg('meridian.dialogs.cancel') },
        ],
      }),
    );
    if (answer === 'save') {
      await saveEach(savables);
      return 'save';
    }
    if (answer === 'discard') {
      for (const savable of savables) await savable.discard();
      return 'discard';
    }
    return 'cancel';
  }

  /** Asks to save everything before exiting. */
  async canExit(): Promise<boolean> {
    return (await this.prompt(untracked(this.all))) !== 'cancel';
  }

  hasUnsavedChanges(): boolean {
    return untracked(this.all).length > 0;
  }

  /**
   * Handles Save (the savables in the global context, for example the active editor's) and
   * Save All in the global action map. Returns a function that removes the handlers.
   */
  install(actions: GlobalActionMap, context: GlobalContext): () => void {
    const inContext = () => context.lookup.lookupAll(Savable);
    const removers = [
      actions.set(CallbackKeys.save, {
        enabled: () => inContext().length > 0,
        perform: () => saveEach(untracked(inContext)),
      }),
      actions.set(CallbackKeys.saveAll, {
        enabled: () => this.all().length > 0,
        perform: () => this.saveAll(),
      }),
    ];
    return () => {
      for (const remove of removers) remove();
    };
  }
}

async function saveEach(savables: readonly Savable[]): Promise<void> {
  let failure: unknown = null;
  for (const savable of savables) {
    try {
      await savable.save();
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure !== null) {
    throw failure instanceof Error ? failure : new Error('A save failed.', { cause: failure });
  }
}
