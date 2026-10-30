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
            'Actions/Edit': [
              {
                id: 'delete',
                attrs: {
                  label: 'Delete',
                  title: { kind: 'message', key: 'crm.delete' },
                  hint: { kind: 'message', key: 'crm.count', params: { n: 2 } },
                  run: () => undefined,
                  missing: undefined,
                },
                instance: () => ({}),
              },
              { id: 'copy', attrs: { cycle: cyclic() } },
            ],
            'Menu/Edit': [{ id: 'delete', ref: 'Actions/Edit/delete', position: 100 }],
            Empty: [{ id: 'hider', hidden: ['nothing'] }],
          },
        }),
      ],
    });
    const fixture = TestBed.createComponent(ContributionInspector);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const list = () => host.querySelector<HTMLElement>('[role="listbox"]');
    const folders = () =>
      [...host.querySelectorAll('[role="option"]')].map((o) => o.textContent.trim());
    const heading = () => host.querySelector('h3')?.textContent.trim().replace(/\s+/g, ' ');
    const press = async (key: string) => {
      list()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      await fixture.whenStable();
    };
    const filter = async (text: string) => {
      const input = host.querySelector('input');
      if (!input) throw new Error('missing filter input');
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { fixture, host, list, folders, heading, press, filter };
  }

  /** The attribute keys and values shown in a row. */
  function attrs(row: Element | null): string[][] {
    return [...(row?.querySelectorAll('.attrs div') ?? [])].map((d) => [
      d.querySelector('dt')?.textContent ?? '',
      d.querySelector('dd')?.textContent ?? '',
    ]);
  }

  function cyclic(): unknown {
    const value: Record<string, unknown> = {};
    value['self'] = value;
    return value;
  }

  afterEach(() => {
    document.body.querySelectorAll('mp-contribution-inspector').forEach((e) => {
      e.remove();
    });
  });

  it('lists the folders with their counts and shows the first folder', async () => {
    const { host, folders, heading, list } = await render();
    expect(folders()).toEqual(['Actions0', 'Actions/Edit2', 'Empty0', 'Menu0', 'Menu/Edit1']);
    expect(host.querySelector('[role="option"] .parent')?.textContent).toBe('');
    expect(host.querySelectorAll('[role="option"] .parent')[1]?.textContent).toBe('Actions/');
    expect(host.querySelector('.summary')?.textContent).toBe('5 folders, 3 entries');
    expect(heading()).toBe('Actions 0 entries');
    expect(host.querySelector('.entries .empty')?.textContent).toBe('No visible entries.');
    expect(list()?.getAttribute('aria-activedescendant')).toBe(
      host.querySelector('[role="option"]')?.id,
    );
  });

  it('shows a folder’s entries with contributors, links, lazy code and attributes', async () => {
    const { host, heading, fixture } = await render();
    host.querySelectorAll<HTMLElement>('[role="option"]')[4]?.click();
    await fixture.whenStable();
    expect(heading()).toBe('Menu/Edit 1 entry');
    const cells = [...host.querySelectorAll('tbody tr:first-child td')].map((td) =>
      td.textContent.trim(),
    );
    expect(cells.slice(0, 5)).toEqual([
      'delete',
      '100',
      'crm.actions',
      'Actions/Edit/delete',
      'Lazy',
    ]);
    // A link shows the attributes and the code of what it links to.
    expect(attrs(host.querySelector('tbody tr:first-child'))).toEqual([
      ['label', '"Delete"'],
      ['title', "msg('crm.delete')"],
      ['hint', `msg('crm.count', {"n":2})`],
      ['run', 'ƒ()'],
      ['missing', 'undefined'],
    ]);
    expect(host.querySelector('tbody .chip')?.textContent).toBe('crm.actions');
    expect(host.querySelector('table')?.getAttribute('aria-labelledby')).toBe(
      host.querySelector('h3')?.id,
    );

    host.querySelectorAll<HTMLElement>('[role="option"]')[1]?.click();
    await fixture.whenStable();
    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows.map((tr) => tr.querySelector('td')?.textContent)).toEqual(['delete', 'copy']);
    expect(rows[0]?.querySelectorAll('td')[4]?.textContent.trim()).toBe('Lazy');
    expect(attrs(rows[1] ?? null)).toEqual([['cycle', '(not JSON)']]);
  });

  it('moves through the folders with the keyboard', async () => {
    const { heading, press } = await render();
    await press('ArrowDown');
    expect(heading()).toBe('Actions/Edit 2 entries');
    await press('End');
    expect(heading()).toBe('Menu/Edit 1 entry');
    await press('ArrowDown');
    expect(heading()).toBe('Menu/Edit 1 entry');
    await press('PageUp');
    expect(heading()).toBe('Actions 0 entries');
    await press('PageDown');
    expect(heading()).toBe('Menu/Edit 1 entry');
    await press('Home');
    expect(heading()).toBe('Actions 0 entries');
    await press('ArrowUp');
    expect(heading()).toBe('Actions 0 entries');
    await press('x');
    expect(heading()).toBe('Actions 0 entries');
  });

  it('filters by folder path, or by entry id within folders', async () => {
    const { host, folders, heading, filter } = await render();
    await filter('menu');
    expect(folders()).toEqual(['Menu0', 'Menu/Edit1']);
    expect(heading()).toBe('Menu 0 entries');

    await filter('COPY');
    expect(folders()).toEqual(['Actions/Edit1']);
    expect(
      [...host.querySelectorAll('tbody tr td:first-child')].map((td) => td.textContent),
    ).toEqual(['copy']);
    expect(host.querySelector('.summary')?.textContent).toBe('1 folder, 1 entry');

    await filter('nothing-matches');
    expect(host.querySelector('[role="listbox"]')).toBeNull();
    expect(host.textContent).toContain('No folders match.');
    expect(host.querySelector('h3')).toBeNull();
  });
});
