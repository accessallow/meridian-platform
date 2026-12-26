import { TestBed } from '@angular/core/testing';
import { ActionMap, CallbackKeys } from '@meridian/actions';
import { coreModule } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { ViewContext, WindowManager } from '@meridian/windows';
import { parseAnsi, PLAIN } from './ansi';
import { messages } from './i18n/messages.en';
import { findMatches, linePieces } from './find';
import { IOProvider, MAX_OUTPUT_LINES, OUTPUT_VIEW_ID } from './io';
import { OutputView } from './output-view';

const ESC = '\u001b';

function el(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
}

describe('parseAnsi', () => {
  it('splits text into styled runs', () => {
    const { runs, style } = parseAnsi(
      `plain ${ESC}[31mred ${ESC}[1;92mbright bold${ESC}[22m thin${ESC}[39m default${ESC}[0m`,
    );
    expect(runs.map((r) => [r.text, r.style.color, r.style.bold])).toEqual([
      ['plain ', null, false],
      ['red ', 1, false],
      ['bright bold', 10, true],
      [' thin', 10, false],
      [' default', null, false],
    ]);
    expect(style).toEqual(PLAIN);
  });

  it('carries the style over and strips other sequences', () => {
    const first = parseAnsi(`${ESC}[33mwarn`);
    const second = parseAnsi(`ing${ESC}[2K${ESC}[m!`, first.style);
    expect(second.runs.map((r) => [r.text, r.style.color])).toEqual([
      ['ing', 3],
      ['!', null],
    ]);
  });
});

describe('find', () => {
  it('finds case-insensitive matches and cuts lines at them', () => {
    const lines = [
      {
        id: 0,
        text: 'Error: error',
        segments: [
          { text: 'Error: ', stream: 'err' as const, color: 1, bold: true, link: null },
          { text: 'error', stream: 'out' as const, color: null, bold: false, link: null },
        ],
      },
    ];
    expect(findMatches(lines, '')).toEqual([]);
    const matches = findMatches(lines, 'ERROR');
    expect(matches).toEqual([
      { lineId: 0, start: 0, end: 5 },
      { lineId: 0, start: 7, end: 12 },
    ]);
    const line = lines[0];
    if (!line) throw new Error('missing line');
    expect(linePieces(line, matches, 3).map((p) => [p.text, p.classes, p.match])).toEqual([
      ['Error', 'err c1 bold', 3],
      [': ', 'err c1 bold', null],
      ['error', 'out', 4],
    ]);
  });
});

describe('IOProvider', () => {
  let provider: IOProvider;
  const open = vi.fn(() => Promise.resolve('x'));

  beforeEach(async () => {
    open.mockClear();
    const test = await createTestPlatform({
      modules: [coreModule, uiModule],
      providers: [{ provide: WindowManager, useValue: { open } }],
    });
    provider = test.inject(IOProvider);
  });

  it('reuses tabs by name unless a new one is asked for', () => {
    const a = provider.getIO('Build');
    expect(provider.getIO('Build')).toBe(a);
    const b = provider.getIO('Build', true);
    expect(b).not.toBe(a);
    expect(provider.ios()).toEqual([a, b]);
    expect(provider.selected()).toBe(b);
    provider.setSelected(a);
    expect(provider.selected()).toBe(a);
    a.close();
    a.close();
    expect(a.closed()).toBe(true);
    expect(provider.ios()).toEqual([b]);
    expect(provider.selected()).toBe(b);
  });

  it('opens the Output window when a tab is selected', () => {
    const io = provider.getIO('Run');
    io.select();
    expect(open).toHaveBeenCalledWith(OUTPUT_VIEW_ID);
    expect(provider.selected()).toBe(io);
  });

  it('writes lines, partial lines, colours and links', () => {
    const io = provider.getIO('Run');
    const clicked: string[] = [];
    io.out.print('Compiling ');
    io.out.print(`${ESC}[32mok${ESC}[0m`);
    io.out.println();
    io.err.println('Failed: see');
    io.out.println('file.ts:3', () => clicked.push('file'));
    io.out.println('docs', { onClick: () => clicked.push('docs'), important: true });
    io.out.print('a\n\nb');
    const lines = io.lines();
    expect(lines.map((l) => l.text)).toEqual([
      'Compiling ok',
      'Failed: see',
      'file.ts:3',
      'docs',
      'a',
      '',
      'b',
    ]);
    expect(lines[0]?.segments.map((s) => s.color)).toEqual([null, 2]);
    expect(lines[1]?.segments[0]?.stream).toBe('err');
    lines[2]?.segments[0]?.link?.onClick();
    expect(lines[3]?.segments[0]?.link?.important).toBe(true);
    expect(clicked).toEqual(['file']);
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
    io.out.reset();
    expect(io.lines()).toEqual([]);
  });

  it('keeps at most the maximum number of lines', () => {
    const io = provider.getIO('Flood');
    io.out.print('x\n'.repeat(MAX_OUTPUT_LINES + 5));
    expect(io.lines()).toHaveLength(MAX_OUTPUT_LINES);
    expect(io.lines()[0]?.id).toBe(5);
  });
});

describe('OutputView', () => {
  let provider: IOProvider;
  const actionMap = new ActionMap();

  async function render() {
    const fixture = TestBed.createComponent(OutputView);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  beforeEach(async () => {
    const test = await createTestPlatform({
      modules: [coreModule, uiModule],
      providers: [{ provide: ViewContext, useValue: { actionMap } }],
    });
    await test.i18n.addMessages('meridian.output', { en: () => messages });
    provider = test.inject(IOProvider);
  });

  afterEach(() => {
    document.body.querySelectorAll('mp-output-view').forEach((e) => {
      e.remove();
    });
  });

  it('shows the selected tab and its tools', async () => {
    const { fixture, host } = await render();
    expect(host.textContent).toContain('No output.');
    expect(actionMap.get(CallbackKeys.find)?.enabled?.()).toBe(false);
    const build = provider.getIO('Build');
    build.out.println('one');
    const clicked: string[] = [];
    build.err.println('two', () => clicked.push('two'));
    await fixture.whenStable();
    expect(host.querySelector('[role="tablist"]')).toBeNull();
    expect(el(host, '.title').textContent).toBe('Build');
    const log = el(host, '[role="log"]');
    expect(log.getAttribute('aria-label')).toBe('Build');
    expect([...log.querySelectorAll('.line')].map((l) => l.textContent)).toEqual(['one', 'two']);
    el(log, 'button.link').click();
    expect(clicked).toEqual(['two']);

    const wrap = el(host, 'button[aria-label="Wrap lines"]');
    wrap.click();
    await fixture.whenStable();
    expect(wrap.getAttribute('aria-pressed')).toBe('true');
    expect(log.classList).toContain('wrap');
    el(host, 'button[aria-label="Clear"]').click();
    await fixture.whenStable();
    expect(log.textContent).toContain('No output.');
    el(host, 'button[aria-label="Close tab"]').click();
    await fixture.whenStable();
    expect(provider.ios()).toEqual([]);
  });

  it('switches tabs with the mouse and the arrow keys', async () => {
    const { fixture, host } = await render();
    provider.getIO('One').out.println('first');
    provider.getIO('Two').out.println('second');
    await fixture.whenStable();
    const tabs = [...host.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    expect(el(host, '[role="log"]').getAttribute('aria-labelledby')).toBe(tabs[1]?.id);
    tabs[0]?.click();
    await fixture.whenStable();
    expect(el(host, '[role="log"]').textContent).toContain('first');
    for (const key of ['ArrowRight', 'ArrowLeft', 'End', 'Home', 'x']) {
      tabs[0]?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await fixture.whenStable();
    }
    expect(provider.selected()?.name).toBe('One');
    tabs[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await fixture.whenStable();
    expect(provider.selected()?.name).toBe('Two');
    expect(document.activeElement).toBe(tabs[1]);
  });

  it('finds text with the Find action and moves between matches', async () => {
    const { fixture, host } = await render();
    const io = provider.getIO('Log');
    io.out.println('alpha beta');
    io.out.println('beta gamma beta');
    await fixture.whenStable();
    expect(actionMap.get(CallbackKeys.find)?.enabled?.()).toBe(true);
    await actionMap.get(CallbackKeys.find)?.perform();
    await fixture.whenStable();
    const input = el(host, '.find input') as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    input.value = 'BETA';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el(host, '.count').textContent).toBe('1 of 3');
    expect(host.querySelectorAll('.match')).toHaveLength(3);
    expect(el(host, '.match.current').textContent).toBe('beta');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();
    expect(el(host, '.count').textContent).toBe('2 of 3');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    await fixture.whenStable();
    expect(el(host, '.count').textContent).toBe('3 of 3');
    el(host, 'button[aria-label="Next match"]').click();
    el(host, 'button[aria-label="Previous match"]').click();
    await fixture.whenStable();
    expect(el(host, '.count').textContent).toBe('3 of 3');
    input.value = 'zeta';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el(host, '.count').textContent).toBe('No matches');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(host.querySelector('.find')).toBeNull();
    expect(document.activeElement).toBe(el(host, '[role="log"]'));
    el(host, 'button[aria-label="Find"]').click();
    await fixture.whenStable();
    el(host, 'button[aria-label="Close find"]').click();
    await fixture.whenStable();
    expect(host.querySelector('.find')).toBeNull();
  });

  it('stops following the end when the user scrolled up, even before the scroll event', async () => {
    const { fixture, host } = await render();
    const io = provider.getIO('Race');
    io.out.println('first');
    const log = el(host, '[role="log"]');
    vi.spyOn(log, 'scrollHeight', 'get').mockReturnValue(1000);
    await fixture.whenStable();
    expect(log.scrollTop).toBe(1000);
    // The user scrolls up and output arrives in the same frame, before the scroll event.
    log.scrollTop = 100;
    io.out.println('second');
    await fixture.whenStable();
    expect(log.scrollTop).toBe(100);
    // Back at the bottom, it follows again.
    log.scrollTop = 1000;
    log.dispatchEvent(new Event('scroll'));
    io.out.println('third');
    await fixture.whenStable();
    expect(log.scrollTop).toBe(1000);
  });

  it('scrolls to the current match only, and to nothing without a search', async () => {
    const seen: string[] = [];
    const scroll = vi.fn(function (this: Element) {
      seen.push(this.textContent);
    });
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      value: scroll,
      configurable: true,
    });
    try {
      const { fixture, host } = await render();
      const io = provider.getIO('Quiet');
      io.out.println('one');
      io.out.println('two');
      await fixture.whenStable();
      expect(seen).toEqual([]);
      expect(host.querySelector('.current')).toBeNull();
      await actionMap.get(CallbackKeys.find)?.perform();
      await fixture.whenStable();
      const input = el(host, '.find input') as HTMLInputElement;
      input.value = 'two';
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(new Set(seen)).toEqual(new Set(['two']));
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('renders only the lines in view, follows the end, and renders the current match', async () => {
    const { fixture, host } = await render();
    const io = provider.getIO('Long');
    for (let i = 0; i < 5000; i++) io.out.println(`line ${String(i)}`);
    await fixture.whenStable();
    const log = el(host, '[role="log"]');
    const lines = () => [...log.querySelectorAll('.line')].map((l) => l.textContent);
    // jsdom has no layout: the viewport assumes 600 pixels, 35 lines of 17.
    expect(lines().length).toBeLessThan(60);
    expect(el(log, '.spacer').style.height).toBe(`${String(5000 * 17)}px`);
    expect(lines()).toContain('line 0');

    // Follows the end as output arrives (jsdom reports a scroll height of 0, so set one).
    vi.spyOn(log, 'scrollHeight', 'get').mockReturnValue(5001 * 17);
    io.out.println('the end');
    await fixture.whenStable();
    expect(lines()).toContain('the end');
    expect(lines().length).toBeLessThan(60);

    await actionMap.get(CallbackKeys.find)?.perform();
    await fixture.whenStable();
    const input = el(host, '.find input') as HTMLInputElement;
    input.value = 'line 2500';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el(host, '.match.current').textContent).toBe('line 2500');

    el(host, 'button[aria-label="Wrap lines"]').click();
    await fixture.whenStable();
    expect(lines()).toHaveLength(5001);
  });
});
