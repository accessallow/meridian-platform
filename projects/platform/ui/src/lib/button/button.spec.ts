import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { coreModule } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '../ui-module';
import { Button, IconButton } from './button';

@Component({
  imports: [Button, IconButton],
  template: `
    <button mpButton id="plain">Plain</button>
    <button mpButton id="primary" variant="primary" icon="save">Save</button>
    <button mpButton id="quiet" variant="quiet">Quiet</button>
    <button
      mpIconButton
      id="icon"
      icon="delete"
      label="Delete"
      [tooltip]="tooltip()"
      [pressed]="pressed()"
    ></button>
    <button mpIconButton id="toggle" icon="check" label="Bold" pressed></button>
  `,
})
class Host {
  readonly tooltip = signal('');
  readonly pressed = signal<boolean | null>(null);
}

describe('Button and IconButton', () => {
  async function render() {
    await createTestPlatform({ modules: [coreModule, uiModule] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const el = (id: string) => {
      const element = host.querySelector(`#${id}`);
      if (!(element instanceof HTMLElement)) throw new Error(`no #${id}`);
      return element;
    };
    return { fixture, el };
  }

  it('styles text buttons by variant and renders an optional icon', async () => {
    const { el } = await render();
    expect(el('plain').classList.contains('mp-primary')).toBe(false);
    expect(el('primary').classList.contains('mp-primary')).toBe(true);
    expect(el('primary').querySelector('mp-icon')?.getAttribute('data-icon')).toBe('save');
    expect(el('primary').textContent.trim()).toBe('Save');
    expect(el('quiet').classList.contains('mp-quiet')).toBe(true);
    expect(el('plain').querySelector('mp-icon')).toBeNull();
  });

  it('gives icon buttons an accessible name, a tooltip and an optional pressed state', async () => {
    const { fixture, el } = await render();
    expect(el('icon').getAttribute('aria-label')).toBe('Delete');
    expect(el('icon').getAttribute('title')).toBe('Delete');
    expect(el('icon').hasAttribute('aria-pressed')).toBe(false);
    expect(el('toggle').getAttribute('aria-pressed')).toBe('true');

    fixture.componentInstance.tooltip.set('Delete (Delete)');
    fixture.componentInstance.pressed.set(false);
    await fixture.whenStable();
    expect(el('icon').getAttribute('title')).toBe('Delete (Delete)');
    expect(el('icon').getAttribute('aria-pressed')).toBe('false');
  });
});
