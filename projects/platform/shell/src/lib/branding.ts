import { InjectionToken } from '@angular/core';
import { MessageBundle } from '@meridian/core';
import { BrandTokens, IconDefinition } from '@meridian/ui';

/**
 * How an application brands the platform: the NetBeans branding overlay. An application supplies
 * one (CRM Studio's `branding.ts`) and never forks platform code or strings.
 */
export interface Branding {
  /** Shown in the splash screen, the window title, About and the empty workspace. */
  readonly applicationName: string;
  /** Shown in the splash screen and About. */
  readonly version?: string;
  /** A short line under the name in the splash screen and About. */
  readonly tagline?: string;
  /** Messages that override any module's messages, per locale: `{ en: { 'meridian.x': '…' } }`. */
  readonly messages?: Readonly<Record<string, MessageBundle>>;
  /** Icons that replace built-in or module icons, or add new ones, by id. */
  readonly icons?: Readonly<Record<string, IconDefinition>>;
  /** An image shown in the splash screen (a URL or `data:` URI). */
  readonly splashImage?: string;
  /** The page's icon (a URL or `data:` URI). */
  readonly favicon?: string;
  /** Design token overrides, for example `{ light: { 'color-accent': '#7b3fb3' } }`. */
  readonly tokens?: BrandTokens;
}

/** The application's branding. */
export const BRANDING = new InjectionToken<Branding>('BRANDING', {
  factory: () => ({ applicationName: 'Meridian' }),
});

/** Allowed plugin catalogue URLs, used by the Plugin Manager (Phase 8). */
export const PLUGIN_CATALOGS = new InjectionToken<readonly string[]>('PLUGIN_CATALOGS', {
  factory: () => [],
});
