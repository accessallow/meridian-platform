import { computed, inject, Injectable, Signal } from '@angular/core';
import { ContributionRegistry, LayerDefinition, MessageRef, ResolvedEntry } from '@meridian/core';

/** The folder of MIME type registrations. */
export const MIME_FOLDER = 'MIMEResolvers';

/** The MIME type of names nothing matches. */
export const UNKNOWN_MIME_TYPE = 'content/unknown';

/** Maps file names to a MIME type. */
export interface MimeTypeRegistration {
  /** For example `'text/x-customer+json'`. */
  readonly mimeType: string;
  /** Extensions without the dot, matched case-insensitively: `['customer']`. */
  readonly extensions?: readonly string[];
  /** Full name suffixes, matched before extensions: `['.customer.json']`. */
  readonly suffixes?: readonly string[];
  readonly displayName?: MessageRef;
  /** The icon of files of this type. */
  readonly icon?: string;
  /** Lower positions are tried first. */
  readonly position?: number;
}

/**
 * Registers MIME types in the `MIMEResolvers` folder: the NetBeans MIME resolver declarations.
 *
 * @example
 * layer: registerMimeTypes({ mimeType: 'text/x-customer+json', suffixes: ['.customer.json'] })
 */
export function registerMimeTypes(
  ...registrations: readonly MimeTypeRegistration[]
): LayerDefinition {
  return {
    [MIME_FOLDER]: registrations.map((r) => ({
      id: r.mimeType.replaceAll('/', '~'),
      ...(r.position !== undefined ? { position: r.position } : {}),
      attrs: {
        mimeType: r.mimeType,
        extensions: (r.extensions ?? []).map((e) => e.toLowerCase()),
        suffixes: (r.suffixes ?? []).map((s) => s.toLowerCase()),
        ...(r.displayName !== undefined ? { displayName: r.displayName } : {}),
        ...(r.icon !== undefined ? { icon: r.icon } : {}),
      },
    })),
  };
}

/** A registered MIME type. */
export interface MimeType {
  readonly mimeType: string;
  readonly extensions: readonly string[];
  readonly suffixes: readonly string[];
  readonly displayName: MessageRef;
  readonly icon: string | null;
}

function toMimeType(entry: ResolvedEntry): MimeType {
  const attrs = entry.attrs;
  const strings = (value: unknown) =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  const mimeType = typeof attrs['mimeType'] === 'string' ? attrs['mimeType'] : entry.id;
  return {
    mimeType,
    extensions: strings(attrs['extensions']),
    suffixes: strings(attrs['suffixes']),
    displayName: (attrs['displayName'] as MessageRef | undefined) ?? mimeType,
    icon: typeof attrs['icon'] === 'string' ? attrs['icon'] : null,
  };
}

/**
 * The general types a MIME type falls back to, most specific first: `text/x-customer+json`
 * gives `['text/x-customer+json', 'application/json', 'text/plain']`. MultiView elements and
 * DataObject factories are looked up along this chain.
 */
export function mimeChain(mimeType: string): readonly string[] {
  const chain = [mimeType];
  const suffix = /\+(json|xml)$/.exec(mimeType)?.[1];
  if (suffix) chain.push(`application/${suffix}`);
  const textual =
    mimeType.startsWith('text/') ||
    chain.some((m) => m === 'application/json' || m === 'application/xml');
  if (textual && !chain.includes('text/plain')) chain.push('text/plain');
  return chain;
}

/** Resolves file names to MIME types from the `MIMEResolvers` folder. */
@Injectable({ providedIn: 'root' })
export class MimeRegistry {
  private readonly registry = inject(ContributionRegistry);

  /** The registered types, in resolution order. */
  readonly types: Signal<readonly MimeType[]> = computed(() =>
    this.registry.folder(MIME_FOLDER).entries().map(toMimeType),
  );

  /** The MIME type of a file named `name` (folders are `'folder'`). Reads signals. */
  resolve(name: string, isFolder = false): string {
    if (isFolder) return 'folder';
    const lower = name.toLowerCase();
    const types = this.types();
    const bySuffix = types.find((t) => t.suffixes.some((s) => lower.endsWith(s)));
    if (bySuffix) return bySuffix.mimeType;
    const dot = lower.lastIndexOf('.');
    const extension = dot > 0 ? lower.slice(dot + 1) : '';
    return types.find((t) => t.extensions.includes(extension))?.mimeType ?? UNKNOWN_MIME_TYPE;
  }

  /** The registration of `mimeType`, if any. */
  find(mimeType: string): MimeType | null {
    return this.types().find((t) => t.mimeType === mimeType) ?? null;
  }

  /** The icon of `mimeType`, following its chain, else `'file'`. */
  iconOf(mimeType: string): string {
    if (mimeType === 'folder') return 'folder';
    for (const type of mimeChain(mimeType)) {
      const icon = this.find(type)?.icon;
      if (icon) return icon;
    }
    return 'file';
  }
}
