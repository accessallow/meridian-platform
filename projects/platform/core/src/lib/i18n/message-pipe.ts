import { inject, Pipe, PipeTransform } from '@angular/core';
import { I18nService } from './i18n-service';
import { MessageParams, MessageRef } from './message';

/**
 * Formats a {@link MessageRef} in a template: `{{ action.displayName | mpMessage }}`.
 *
 * The pipe is impure so that it re-formats when the locale or a bundle changes. Formatting reads
 * signals, so a locale switch also schedules change detection for the view.
 */
@Pipe({ name: 'mpMessage', pure: false })
export class MessagePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(ref: MessageRef, params?: MessageParams): string {
    return this.i18n.format(ref, params);
  }
}
