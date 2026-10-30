import { TestBed } from '@angular/core/testing';
import { BarChart } from './charts';
import { Bar } from './sales';

function render(inputs: { bars: readonly Bar[]; horizontal?: boolean; interactive?: boolean }) {
  const fixture = TestBed.createComponent(BarChart);
  fixture.componentRef.setInput('title', 'Revenue');
  fixture.componentRef.setInput('bars', inputs.bars);
  fixture.componentRef.setInput('horizontal', inputs.horizontal ?? false);
  fixture.componentRef.setInput('interactive', inputs.interactive ?? false);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const selected: Bar[] = [];
  fixture.componentInstance.selected.subscribe((bar) => selected.push(bar));
  return { fixture, root, selected };
}

function svg(root: HTMLElement): SVGElement {
  const element = root.querySelector('svg');
  if (!element) throw new Error('no svg');
  return element;
}

const MONTHS: Bar[] = [
  { label: 'Sep 2026', tick: 'Sep ’26', value: 1000, key: '2026-09' },
  { label: 'Oct 2026', tick: 'Oct', value: 2500, key: '2026-10' },
];

describe('BarChart', () => {
  it('draws an axis, month labels and a data table, as one image when not interactive', () => {
    const { root } = render({ bars: MONTHS });
    expect(svg(root).getAttribute('role')).toBe('img');
    expect(svg(root).getAttribute('aria-label')).toBe('Revenue: Sep 2026 €1,000, Oct 2026 €2,500');
    const texts = [...root.querySelectorAll('svg text')].map((t) => t.textContent.trim());
    expect(texts).toEqual(['€0', '€1K', '€2K', '€3K', 'Sep ’26', 'Oct']);
    expect(root.querySelector('g.bar[tabindex]')).toBeNull();
    expect([...root.querySelectorAll('td')].map((td) => td.textContent)).toEqual([
      '€1,000',
      '€2,500',
    ]);
  });

  it('shows the value of the bar under the pointer or with focus', () => {
    const { fixture, root } = render({ bars: MONTHS });
    const [, second] = root.querySelectorAll('g.bar');
    second?.dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();
    expect(root.querySelector('.tooltip')?.textContent.trim()).toBe('Oct 2026 €2,500');
    svg(root).dispatchEvent(new Event('mouseleave'));
    fixture.detectChanges();
    expect(root.querySelector('.tooltip')).toBeNull();
  });

  it('makes bars buttons that emit on click, Enter and Space when interactive', () => {
    const bars: Bar[] = [
      { label: 'Acme', value: 3, key: 'A' },
      { label: 'A customer with a very long name indeed', value: 1, key: 'B' },
    ];
    const { root, selected } = render({ bars, horizontal: true, interactive: true });
    expect(svg(root).getAttribute('role')).toBe('group');
    const buttons = [...root.querySelectorAll('g[role="button"]')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Acme €3',
      'A customer with a very long name indeed €1',
    ]);
    expect(buttons.every((b) => b.getAttribute('tabindex') === '0')).toBe(true);
    const label = root.querySelectorAll('text.label')[1];
    expect(label?.textContent.trim()).toBe('A customer with a very long name indeed');
    expect(label?.getAttribute('clip-path')).toMatch(/^url\(#crm-chart-labels-\d+\)$/);
    buttons[0]?.dispatchEvent(new MouseEvent('click'));
    buttons[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    buttons[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    buttons[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    expect(selected.map((b) => b.key)).toEqual(['A', 'B', 'B']);
  });
});
