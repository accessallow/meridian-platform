import { Signal } from '@angular/core';
import { capability } from '@meridian/core';

/** Something that can be opened, usually in an editor: the `OpenCookie` equivalent. */
export interface Openable {
  open(): Promise<void>;
}
export const Openable = capability<Openable>('meridian.Openable');

/** Something that can be opened for editing: the `EditCookie` equivalent. */
export interface Editable {
  edit(): Promise<void>;
}
export const Editable = capability<Editable>('meridian.Editable');

/**
 * Unsaved changes that can be saved: the `SaveCookie`/`Savable` equivalent. A DataObject has
 * one in its lookup only while it is modified.
 */
export interface Savable {
  /** The name shown in save prompts. Reads signals. */
  readonly displayName: Signal<string>;
  save(): Promise<void>;
  /** Throws the changes away. */
  discard(): Promise<void>;
}
export const Savable = capability<Savable>('meridian.Savable');

/** Something open that can be closed, asking to save first: the `CloseCookie` equivalent. */
export interface Closable {
  /** Resolves with whether it closed. */
  close(): Promise<boolean>;
}
export const Closable = capability<Closable>('meridian.Closable');

/** Something that can be renamed. */
export interface Renameable {
  rename(name: string): Promise<void>;
}
export const Renameable = capability<Renameable>('meridian.Renameable');
