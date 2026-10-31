import { TestBed } from '@angular/core/testing';
import { coreModule } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { FONT_SIZE_RANGE, ThemeService } from './theme-service';
import { ThemeStyles } from './theme-styles';
import {
  checkContrast,
  CONTRAST_REQUIREMENTS,
  contrastRatio,
  DARK_TOKENS,
  HIGH_CONTRAST_DARK_TOKENS,
  HIGH_CONTRAST_LIGHT_TOKENS,
  LIGHT_TOKENS,
  relativeLuminance,
} from './tokens';

describe('ThemeStyles', () => {
  beforeEach(async () => {
    await createTestPlatform({ modules: [coreModule] });
  });

  afterEach(() => {
    const root = document.documentElement;
    for (const name of ['data-mp-theme', 'data-mp-density', 'data-mp-contrast', 'style']) {
      root.removeAttribute(name);
    }
  });

  it('adds the design tokens as global styles', async () => {
    const fixture = TestBed.createComponent(ThemeStyles);
    await fixture.whenStable();
    const css = [...document.head.querySelectorAll('style')].map((s) => s.textContent).join('\n');
    expect(css).toContain('--mp-color-accent');
    expect(css).toContain('data-mp-theme');
    expect(css).toContain("[data-mp-contrast='high']");
    expect(css).toContain('.mp-menu-item');
    expect(document.querySelectorAll('#mp-theme-tokens')).toHaveLength(1);
    TestBed.createComponent(ThemeStyles);
    expect(document.querySelectorAll('#mp-theme-tokens')).toHaveLength(1);
  });

  it('applies the appearance choices and the branding tokens to the document', async () => {
    const theme = TestBed.inject(ThemeService);
    const fixture = TestBed.createComponent(ThemeStyles);
    await fixture.whenStable();
    const root = document.documentElement;
    expect(root.hasAttribute('data-mp-theme')).toBe(false);
    expect(root.getAttribute('data-mp-density')).toBe('compact');
    expect(root.style.getPropertyValue('--mp-font-size')).toBe('13px');

    theme.setTheme('dark');
    theme.setDensity('comfortable');
    theme.setFontSize(16.4);
    theme.setHighContrast(true);
    theme.setBrandTokens({
      light: { 'color-accent': '#123456' },
      dark: { 'color-accent': '#abcdef' },
    });
    await fixture.whenStable();
    expect(root.getAttribute('data-mp-theme')).toBe('dark');
    expect(root.getAttribute('data-mp-density')).toBe('comfortable');
    expect(root.getAttribute('data-mp-contrast')).toBe('high');
    expect(root.style.getPropertyValue('--mp-font-size')).toBe('16px');
    expect(root.style.getPropertyValue('--mp-font-size-small')).toBe('15px');
    const css = document.getElementById('mp-theme-tokens')?.textContent ?? '';
    expect(css).toContain('--mp-color-accent: #123456;');
    expect(css).toContain('--mp-color-accent: #abcdef;');

    theme.setFontSize(99);
    expect(theme.fontSize()).toBe(FONT_SIZE_RANGE.max);
    theme.setFontSize(Number.NaN);
    expect(theme.fontSize()).toBe(FONT_SIZE_RANGE.default);
    theme.reset();
    await fixture.whenStable();
    expect(theme.theme()).toBe('system');
    expect(root.hasAttribute('data-mp-contrast')).toBe(false);
  });
});

describe('contrast', () => {
  it('computes WCAG luminance and contrast', () => {
    expect(relativeLuminance('#fff')).toBeCloseTo(1);
    expect(relativeLuminance('#000000')).toBe(0);
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21);
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21);
    expect(() => relativeLuminance('red')).toThrow('Not a hex colour');
  });

  it('every theme meets WCAG 2.2 AA for text and focus indicators', () => {
    expect(checkContrast(LIGHT_TOKENS)).toEqual([]);
    expect(checkContrast(DARK_TOKENS)).toEqual([]);
    expect(checkContrast({ ...LIGHT_TOKENS, ...HIGH_CONTRAST_LIGHT_TOKENS })).toEqual([]);
    expect(checkContrast({ ...DARK_TOKENS, ...HIGH_CONTRAST_DARK_TOKENS })).toEqual([]);
  });

  it('checks secondary text on the selection colour', () => {
    const selected = CONTRAST_REQUIREMENTS.filter((r) => r.background === 'color-selected');
    expect(selected.map((r) => r.foreground)).toEqual(['color-text', 'color-text-muted']);
    // The dark theme's earlier secondary text was too dim on a selected row.
    expect(checkContrast({ ...DARK_TOKENS, 'color-text-muted': '#a8a8ad' }, selected)).toEqual([
      'color-text-muted on color-selected: 4.05 < 4.5',
    ]);
  });

  it('control borders meet 3:1 in every theme (WCAG 1.4.11)', () => {
    const controls = CONTRAST_REQUIREMENTS.filter((r) => r.foreground === 'color-control-border');
    expect(controls.map((r) => r.background)).toEqual([
      'color-background',
      'color-surface',
      'color-chrome',
    ]);
    expect(checkContrast(LIGHT_TOKENS, controls)).toEqual([]);
    expect(checkContrast(DARK_TOKENS, controls)).toEqual([]);
    expect(checkContrast({ ...LIGHT_TOKENS, 'color-control-border': '#c4c4c8' }, controls)).toEqual(
      [
        'color-control-border on color-background: 1.57 < 3',
        'color-control-border on color-surface: 1.74 < 3',
        'color-control-border on color-chrome: 1.43 < 3',
      ],
    );
  });

  it('high contrast borders meet 3:1, and failures are reported', () => {
    const borders = ['color-background', 'color-surface'].map((background) => ({
      foreground: 'color-border',
      background,
      minimum: 3,
    }));
    expect(checkContrast({ ...LIGHT_TOKENS, ...HIGH_CONTRAST_LIGHT_TOKENS }, borders)).toEqual([]);
    expect(checkContrast({ ...DARK_TOKENS, ...HIGH_CONTRAST_DARK_TOKENS }, borders)).toEqual([]);
    expect(checkContrast({ 'color-text': '#777777', 'color-surface': '#888888' })).toEqual([
      'color-text on color-surface: 1.26 < 4.5',
    ]);
  });
});
