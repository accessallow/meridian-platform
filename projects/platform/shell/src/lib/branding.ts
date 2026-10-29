import { InjectionToken } from '@angular/core';
import { MessageBundle } from '@meridian/core';

/**
 * How an application brands the platform (the NetBeans branding overlay). Phase 7 extends this
 * with icons, splash artwork, favicon and design tokens.
 */
export interface Branding {
  /** Shown in the splash screen, the window title and the empty workspace. */
  readonly applicationName: string;
  /** Messages that override any module's messages, per locale. */
  readonly messages?: Readonly<Record<string, MessageBundle>>;
}

/** The application's branding. */
export const BRANDING = new InjectionToken<Branding>('BRANDING', {
  factory: () => ({ applicationName: 'Meridian' }),
});

/** Allowed plugin catalogue URLs, used by the Plugin Manager (Phase 8). */
export const PLUGIN_CATALOGS = new InjectionToken<readonly string[]>('PLUGIN_CATALOGS', {
  factory: () => [],
});
