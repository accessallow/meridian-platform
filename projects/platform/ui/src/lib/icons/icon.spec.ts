import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { coreModule, defineModule } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '../ui-module';
import { BUILTIN_ICONS } from './builtin-icons';
import { Icon } from './icon';
import { IconService, MISSING_ICON } from './icon-service';

@Component({
  imports: [Icon],
  template: `<mp-icon [name]="name()" [size]="20" [label]="label()" />`,
})
class Host {
  readonly name = signal('delete');
  readonly label = signal('');
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const icon = () => {
    const element = host.querySelector('mp-icon');
    if (!(element instanceof HTMLElement)) throw new Error('no icon rendered');
    return element;
  };
  return { fixture, icon };
}

describe('Icon', () => {
  it('renders the paths of a built-in icon, decorative by default', async () => {
    await createTestPlatform({ modules: [coreModule, uiModule] });
    const { icon } = await render();
    const svg = icon().querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('20');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect([...icon().querySelectorAll('path')].map((p) => p.getAttribute('d'))).toEqual(
      BUILTIN_ICONS['delete']?.paths,
    );
    expect(icon().getAttribute('aria-hidden')).toBe('true');
    expect(icon().getAttribute('role')).toBeNull();
    expect(icon().dataset['icon']).toBe('delete');
  });

  it('becomes an image with an accessible name when labelled, and follows its inputs', async () => {
    await createTestPlatform({ modules: [coreModule, uiModule] });
    const { fixture, icon } = await render();
    fixture.componentInstance.label.set('Delete');
    fixture.componentInstance.name.set('save');
    await fixture.whenStable();
    expect(icon().getAttribute('role')).toBe('img');
    expect(icon().getAttribute('aria-label')).toBe('Delete');
    expect(icon().getAttribute('aria-hidden')).toBeNull();
    expect(icon().querySelectorAll('path')).toHaveLength(BUILTIN_ICONS['save']?.paths.length ?? 0);
  });

  it('takes the colour of a state from the theme, and ignores colours it does not know', async () => {
    const states = defineModule({
      id: 'acme.states',
      displayName: 'States',
      version: '1.0.0',
      layer: {
        Icons: [
          { id: 'hot', attrs: { paths: ['M0 0h1'], color: 'danger' } },
          { id: 'odd', attrs: { paths: ['M0 0h1'], color: 'toString' } },
        ],
      },
    });
    await createTestPlatform({ modules: [coreModule, uiModule, states] });
    const { fixture, icon } = await render();
    expect(icon().style.color).toBe('');
    fixture.componentInstance.name.set('hot');
    await fixture.whenStable();
    expect(icon().style.color).toBe('var(--mp-color-danger)');
    fixture.componentInstance.name.set('odd');
    await fixture.whenStable();
    expect(icon().style.color).toBe('');
  });

  it('lets a later module (e.g. branding) replace an icon, and supports filled icons', async () => {
    const branding = defineModule({
      id: 'acme.branding',
      displayName: 'Acme',
      version: '1.0.0',
      layer: {
        Icons: [
          { id: 'delete', attrs: { paths: ['M0 0h24v24H0z'], viewBox: '0 0 48 48', filled: true } },
        ],
      },
    });
    await createTestPlatform({ modules: [coreModule, uiModule, branding] });
    const { icon } = await render();
    const svg = icon().querySelector('svg');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 48 48');
    expect(svg?.getAttribute('fill')).toBe('currentColor');
    expect(svg?.getAttribute('stroke')).toBe('none');
  });
});

describe('IconService', () => {
  it('falls back to the missing icon for unknown names and malformed data, warning once', async () => {
    const bad = defineModule({
      id: 'bad',
      displayName: 'Bad',
      version: '1.0.0',
      layer: { Icons: [{ id: 'broken', attrs: { paths: [1, 2] } }] },
    });
    const test = await createTestPlatform({ modules: [coreModule, uiModule, bad] });
    const icons = test.inject(IconService);
    expect(icons.resolve('nope')).toBe(MISSING_ICON);
    expect(icons.icon('nope')()).toBe(MISSING_ICON);
    expect(icons.resolve('broken')).toBe(MISSING_ICON);
    const warnings = test.log
      .records()
      .filter((r) => r.message.startsWith('No module defines the icon'))
      .map((r) => r.message);
    expect(warnings).toEqual([
      'No module defines the icon "nope".',
      'No module defines the icon "broken".',
    ]);
  });
});
