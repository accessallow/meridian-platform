import { computed, DestroyRef, inject, Injectable, Signal, signal } from '@angular/core';
import { I18nService } from '../i18n/i18n-service';
import { MessageRef } from '../i18n/message';

/** Options for {@link StatusDisplayer.setText}. */
export interface StatusTextOptions {
  /** Clear the text after this many milliseconds. `0` keeps it. Default 5000. */
  readonly clearAfterMs?: number;
}

/**
 * Transient status text for the left side of the status bar: the `StatusDisplayer` equivalent.
 * Any module can show a short message; the shell renders it.
 */
@Injectable()
export class StatusDisplayer {
  private readonly i18n = inject(I18nService);
  private readonly current = signal<MessageRef>('');
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** The current status text, formatted for the current locale. */
  readonly text: Signal<string> = computed(() => this.i18n.format(this.current()));

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.clearTimer();
    });
  }

  /** Shows `text`, replacing what was shown. */
  setText(text: MessageRef, options: StatusTextOptions = {}): void {
    this.clearTimer();
    this.current.set(text);
    const clearAfter = options.clearAfterMs ?? 5000;
    if (clearAfter > 0) {
      this.timer = setTimeout(() => {
        this.current.set('');
      }, clearAfter);
    }
  }

  /** Clears the text. */
  clear(): void {
    this.clearTimer();
    this.current.set('');
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
