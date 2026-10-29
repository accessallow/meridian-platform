import { TestBed } from '@angular/core/testing';
import { ThemeStyles } from './theme-styles';

describe('ThemeStyles', () => {
  it('adds the design tokens as global styles', async () => {
    const fixture = TestBed.createComponent(ThemeStyles);
    await fixture.whenStable();
    const css = [...document.head.querySelectorAll('style')].map((s) => s.textContent).join('\n');
    expect(css).toContain('--mp-color-accent');
    expect(css).toContain('data-mp-theme');
    expect(css).toContain('.mp-menu-item');
  });
});
