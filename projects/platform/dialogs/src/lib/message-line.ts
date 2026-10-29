import { I18nService, MessageRef } from '@meridian/core';

/** The notification line of a descriptor: its error, else its warning, else its info. */
export interface MessageLine {
  readonly kind: 'error' | 'warning' | 'info';
  readonly text: string;
}

/** Formats the first of `error`, `warning` and `info` that is set. */
export function messageLine(
  i18n: I18nService,
  line: { error: MessageRef | null; warning: MessageRef | null; info: MessageRef | null },
): MessageLine | null {
  if (line.error) return { kind: 'error', text: i18n.format(line.error) };
  if (line.warning) return { kind: 'warning', text: i18n.format(line.warning) };
  if (line.info) return { kind: 'info', text: i18n.format(line.info) };
  return null;
}

/** The message of an error thrown by `accept` or a wizard's finish. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
