import { TestBed } from '@angular/core/testing';
import { createTestPlatform } from '@meridian/testing';
import { defineModule } from '../module/module-descriptor';
import { ContributionInspector } from './contribution-inspector';

describe('ContributionInspector', () => {
  async function render() {
    await createTestPlatform({
      modules: [
        defineModule({
          id: 'crm.actions',
          displayName: 'Actions',
          version: '1.0.0',
          layer: {
            'Actions/Edit': [{ id: 'delete', attrs: { label: 'Delete' }, instance: () => ({}) }],
            'Menu/Edit': [{ id: 'delete', ref: 'Actions/Edit/delete', position: 100 }],
            Empty: [{ id: 'hider', hidden: ['nothing'] }],
          },
        }),
      ],
    });
    const fixture = TestBed.createComponent(ContributionInspector);
    await fixture.whenStable();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('shows every folder with its entries, contributors, links and attributes', async () => {
    const { host } = await render();
    const folders = [...host.querySelectorAll('h3')].map((h) => h.textContent.trim());
    expect(folders).toEqual(['Actions', 'Actions/Edit', 'Empty', 'Menu', 'Menu/Edit']);

    const menuRow = host.querySelector('section[aria-label="Menu/Edit"] tbody tr');
    const cells = [...(menuRow?.querySelectorAll('td') ?? [])].map((td) => td.textContent.trim());
    expect(cells).toEqual([
      'delete',
      '100',
      'crm.actions',
      'Actions/Edit/delete',
      'lazy',
      '{"label":"Delete"}',
    ]);
    expect(host.querySelector('section[aria-label="Empty"] .empty')?.textContent).toBe(
      'No visible entries.',
    );
  });

  it('filters by folder path or entry id', async () => {
    const { fixture, host } = await render();
    const input = host.querySelector('input');
    if (!input) throw new Error('missing filter input');

    input.value = 'menu';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect([...host.querySelectorAll('h3')].map((h) => h.textContent.trim())).toEqual([
      'Menu',
      'Menu/Edit',
    ]);

    input.value = 'DELETE';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect([...host.querySelectorAll('h3')].map((h) => h.textContent.trim())).toEqual([
      'Actions/Edit',
      'Menu/Edit',
    ]);

    input.value = 'nothing-matches';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(host.textContent).toContain('No folders match.');
  });
});
