import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IndentKeys, indentChange, indentUnit, TextChange } from './indent-keys';

/** Applies a change to `text`, for readable expectations. */
function applied(text: string, change: TextChange | null): [string, number, number] | null {
  if (!change) return null;
  const next = text.slice(0, change.from) + change.insert + text.slice(change.to);
  return [next, change.selectionStart, change.selectionEnd];
}

describe('indentation', () => {
  it('uses the indent the text already has', () => {
    expect(indentUnit('')).toBe('\t');
    expect(indentUnit('a\n\tb')).toBe('\t');
    expect(indentUnit('{\n    "a": {\n      "b": 1\n  }')).toBe('  ');
    expect(indentUnit('a\n   \nb')).toBe('\t');
  });

  it('inserts an indent at the caret, replacing a selection on one line', () => {
    expect(applied('ab', indentChange('ab', 1, 1, '  ', false))).toEqual(['a  b', 3, 3]);
    expect(applied('abc', indentChange('abc', 1, 2, '\t', false))).toEqual(['a\tc', 2, 2]);
  });

  it('indents every selected line, keeping the selection on the same text', () => {
    const text = 'one\ntwo\n\nfour\nfive';
    // From "ne" to "fo": lines one to four; the empty line stays empty.
    expect(applied(text, indentChange(text, 1, 12, '  ', false))).toEqual([
      '  one\n  two\n\n  four\nfive',
      3,
      18,
    ]);
    // A selection ending at the start of a line leaves that line alone.
    expect(applied(text, indentChange(text, 0, 8, '\t', false))).toEqual([
      '\tone\n\ttwo\n\nfour\nfive',
      1,
      10,
    ]);
  });

  it('outdents the line or the selected lines by one indent', () => {
    expect(applied('    a', indentChange('    a', 5, 5, '  ', true))).toEqual(['  a', 3, 3]);
    expect(applied('\t\ta', indentChange('\t\ta', 1, 1, '\t', true))).toEqual(['\ta', 0, 0]);
    const text = '  one\n    two\nthree';
    expect(applied(text, indentChange(text, 3, 16, '  ', true))).toEqual([
      'one\n  two\nthree',
      1,
      12,
    ]);
    // Tabs count as four spaces when the text is indented with tabs.
    expect(applied('      a', indentChange('      a', 0, 0, '\t', true))).toEqual(['  a', 0, 0]);
    expect(indentChange('a\nb', 0, 3, '  ', true)).toBeNull();
  });
});

@Component({
  selector: 'mp-test-indent',
  imports: [IndentKeys],
  template: `<textarea mpIndentKeys [value]="text()" (input)="onInput($event)"></textarea>
    <button type="button">next</button>`,
})
class Host {
  readonly text = signal('a\nb');
  readonly inputs: string[] = [];

  onInput(event: Event): void {
    this.inputs.push((event.target as HTMLTextAreaElement).value);
  }
}

describe('IndentKeys', () => {
  async function render() {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    const area = (fixture.nativeElement as HTMLElement).querySelector('textarea');
    if (!area) throw new Error('No text area');
    const press = (key: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      area.dispatchEvent(event);
      return event;
    };
    return { host: fixture.componentInstance, area, press };
  }

  afterEach(() => {
    document.body.querySelectorAll('mp-test-indent').forEach((e) => {
      e.remove();
    });
  });

  it('indents and outdents on Tab and Shift+Tab, as input', async () => {
    const { host, area, press } = await render();
    area.setSelectionRange(1, 1);
    expect(press('Tab').defaultPrevented).toBe(true);
    expect(area.value).toBe('a\t\nb');
    expect([area.selectionStart, area.selectionEnd]).toEqual([2, 2]);
    area.setSelectionRange(0, area.value.length);
    press('Tab');
    expect(area.value).toBe('\ta\t\n\tb');
    press('Tab', { shiftKey: true });
    expect(area.value).toBe('a\t\nb');
    expect(host.inputs).toEqual(['a\t\nb', '\ta\t\n\tb', 'a\t\nb']);
    // Nothing to outdent: the key is still kept from moving the focus.
    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(host.inputs).toHaveLength(3);
  });

  it('lets Tab move the focus after Escape, once', async () => {
    const { area, press } = await render();
    expect(press('Escape').defaultPrevented).toBe(false);
    expect(press('Shift').defaultPrevented).toBe(false);
    expect(press('Tab', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(press('Tab').defaultPrevented).toBe(true);
    press('Escape');
    press('a');
    expect(press('Tab').defaultPrevented).toBe(true);
    press('Escape');
    area.dispatchEvent(new FocusEvent('blur'));
    expect(press('Tab').defaultPrevented).toBe(true);
    // Shortcuts with Tab are left alone.
    expect(press('Tab', { ctrlKey: true }).defaultPrevented).toBe(false);
  });
});
