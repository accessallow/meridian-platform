/**
 * Parameters for an ICU message. A value may be a signal, in which case the formatted text
 * follows it.
 */
export type MessageParams = Readonly<Record<string, unknown>>;

/** A reference to a localized message: a key into the enabled modules' message bundles. */
export interface LocalizedMessage {
  readonly kind: 'message';
  /** Globally unique key. By convention it starts with the module id, e.g. `'crm.customer.delete'`. */
  readonly key: string;
  readonly params?: MessageParams;
  /** Text shown if no bundle defines the key. Defaults to the key itself. */
  readonly fallback?: string;
}

/**
 * Text that can be shown to the user: either literal text (a plain string, shown as is) or a
 * {@link LocalizedMessage} created with {@link msg}.
 *
 * A `MessageRef` is plain data, so descriptors can use it at module top level. Resolve it to a
 * live `Signal<string>` with `I18nService.text()` or the `mpMessage` pipe.
 */
export type MessageRef = LocalizedMessage | string;

/** Messages for one module and one locale: keys to ICU message format patterns. */
export type MessageBundle = Readonly<Record<string, string>>;

/** Loads a bundle, typically lazily with `() => import('./i18n/de.json')`. */
export type MessageBundleLoader = () =>
  MessageBundle | Promise<MessageBundle | { readonly default: MessageBundle }>;

/** Creates a reference to the localized message `key`. */
export function msg(key: string, params?: MessageParams, fallback?: string): LocalizedMessage {
  return {
    kind: 'message',
    key,
    ...(params ? { params } : {}),
    ...(fallback !== undefined ? { fallback } : {}),
  };
}

/** Whether `ref` is a localized message rather than literal text. */
export function isLocalizedMessage(ref: MessageRef): ref is LocalizedMessage {
  return typeof ref === 'object';
}
