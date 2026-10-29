import { computed, inject, Injectable, Signal, signal } from '@angular/core';
import { PreferencesService } from '@meridian/core';
import { TokenSet } from './tokens';

/** The colour theme: follow the operating system, or force light or dark. */
export type ThemeMode = 'system' | 'light' | 'dark';

/** Control sizes. */
export type Density = 'compact' | 'comfortable';

/** Token overrides an application's branding sets, per theme. */
export interface BrandTokens {
  readonly light?: TokenSet;
  readonly dark?: TokenSet;
}

const THEMES: readonly ThemeMode[] = ['system', 'light', 'dark'];
const DENSITIES: readonly Density[] = ['compact', 'comfortable'];

/** The smallest and largest font size the Appearance options offer, in pixels. */
export const FONT_SIZE_RANGE = { min: 11, max: 20, default: 13 } as const;

/**
 * The appearance the user chose: theme, density, font size and high contrast. The choices are
 * preferences of `meridian.ui`, so they persist. `ThemeStyles` applies them to the document.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly preferences = inject(PreferencesService).forModule('meridian.ui');
  private readonly themePreference = this.preferences.get<string>('theme', 'system');
  private readonly densityPreference = this.preferences.get<string>('density', 'compact');
  private readonly fontSizePreference = this.preferences.get<number>(
    'fontSize',
    FONT_SIZE_RANGE.default,
  );
  private readonly contrastPreference = this.preferences.get('highContrast', false);
  private readonly brand = signal<BrandTokens>({});

  readonly theme: Signal<ThemeMode> = computed(() => {
    const value = this.themePreference();
    return THEMES.find((t) => t === value) ?? 'system';
  });
  readonly density: Signal<Density> = computed(() => {
    const value = this.densityPreference();
    return DENSITIES.find((d) => d === value) ?? 'compact';
  });
  /** The base font size in pixels. */
  readonly fontSize: Signal<number> = computed(() => clampFontSize(this.fontSizePreference()));
  readonly highContrast: Signal<boolean> = this.contrastPreference;
  /** The branding's token overrides. */
  readonly brandTokens: Signal<BrandTokens> = this.brand.asReadonly();

  setTheme(theme: ThemeMode): void {
    this.themePreference.set(theme);
  }

  setDensity(density: Density): void {
    this.densityPreference.set(density);
  }

  setFontSize(size: number): void {
    this.fontSizePreference.set(clampFontSize(size));
  }

  setHighContrast(on: boolean): void {
    this.contrastPreference.set(on);
  }

  /** Sets the branding's token overrides. The shell calls it at startup. */
  setBrandTokens(tokens: BrandTokens): void {
    this.brand.set(tokens);
  }

  /** Restores the default appearance. */
  reset(): void {
    this.themePreference.reset();
    this.densityPreference.reset();
    this.fontSizePreference.reset();
    this.contrastPreference.reset();
  }
}

function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return FONT_SIZE_RANGE.default;
  return Math.min(FONT_SIZE_RANGE.max, Math.max(FONT_SIZE_RANGE.min, Math.round(size)));
}
