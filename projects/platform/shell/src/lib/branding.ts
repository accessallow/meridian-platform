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
  /**
   * An image shown in the splash screen (a URL or `data:` URI). An SVG can have colours for both
   * themes: `@media (prefers-color-scheme: dark)` in it follows the theme of the application.
   */
  readonly splashImage?: string;
  /**
   * The name in two parts, for a splash screen with the image and the name side by side.
   * Without it the name stands below the image.
   */
  readonly wordmark?: { readonly title: string; readonly subtitle: string };
  /** The page's icon (a URL or `data:` URI). */
  readonly favicon?: string;
  /** Design token overrides, for example `{ light: { 'color-accent': '#7b3fb3' } }`. */
  readonly tokens?: BrandTokens;
}

/** The application's branding. */
export const BRANDING = new InjectionToken<Branding>('BRANDING', {
  factory: () => ({ applicationName: 'Meridian' }),
});
