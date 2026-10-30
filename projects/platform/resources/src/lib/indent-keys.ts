import { Directive } from '@angular/core';

/** A replacement of `[from, to)` by `insert`, and the selection afterwards. */
export interface TextChange {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

/**
 * The text's indent: a tab where lines are indented with tabs, otherwise the smallest number of
 * leading spaces, and a tab when nothing is indented yet.
 */
export function indentUnit(text: string): string {
  let spaces = 0;
  for (const line of text.split('\n', 500)) {
    if (line.startsWith('\t')) return '\t';
    const count = /^ +/.exec(line)?.[0].length ?? 0;
    if (count > 0 && line.trim() && (spaces === 0 || count < spaces)) spaces = count;
  }
  return spaces > 0 ? ' '.repeat(Math.min(spaces, 8)) : '\t';
}

/**
 * What Tab (`outdent` false) or Shift+Tab does to the selection `[start, end)`: Tab inserts an
 * indent at the caret, or indents every selected line when the selection spans lines; Shift+Tab
 * removes one indent from the line or the selected lines. `null` when nothing changes.
 */
export function indentChange(
  text: string,
  start: number,
  end: number,
  unit: string,
  outdent: boolean,
): TextChange | null {
  const first = text.lastIndexOf('\n', start - 1) + 1;
  // A selection that ends at the start of a line does not include that line.
  const last = end > start && text.charAt(end - 1) === '\n' ? end - 1 : end;
  const multiline = text.slice(start, last).includes('\n');
  if (!outdent && !multiline) {
    const caret = start + unit.length;
    return { from: start, to: end, insert: unit, selectionStart: caret, selectionEnd: caret };
  }
  const lineEnd = text.indexOf('\n', last);
  const to = lineEnd === -1 ? text.length : lineEnd;
  const lines = text.slice(first, to).split('\n');
  const width = unit === '\t' ? 4 : unit.length;
  let offset = first;
  let startShift = 0;
  let endShift = 0;
  const changed = lines.map((line) => {
    let next: string;
    if (outdent) {
      const remove = line.startsWith('\t') ? 1 : Math.min(width, /^ */.exec(line)?.[0].length ?? 0);
      next = line.slice(remove);
    } else {
      next = line.trim() ? unit + line : line;
    }
    const delta = next.length - line.length;
    // The shift of a position on this line: the indent changes before it, at the line start.
    const shiftAt = (position: number) =>
      delta >= 0 ? delta : -Math.min(-delta, position - offset);
    if (start >= offset && start <= offset + line.length) startShift = shiftAt(start);
    if (end > offset + line.length) endShift += delta;
    else if (end >= offset) endShift += shiftAt(end);
    offset += line.length + 1;
    return next;
  });
  const insert = changed.join('\n');
  if (insert === text.slice(first, to)) return null;
  return {
    from: first,
    to,
    insert,
    selectionStart: start + startShift,
    selectionEnd: Math.max(start + startShift, end + endShift),
  };
}

/**
 * Tab and Shift+Tab indent and outdent in a text area instead of moving the focus. Escape, then
 * Tab or Shift+Tab, moves the focus as usual, so keyboard users are never trapped (WCAG 2.1.2).
 * Changes go through the browser's `insertText` command where it has one, so the field's own
 * undo history and `input` events behave as for typing.
 */
@Directive({
  selector: 'textarea[mpIndentKeys]',
  host: { '(keydown)': 'onKeydown($event)', '(blur)': 'leaving = false' },
})
export class IndentKeys {
  /** Set by Escape: the next Tab moves the focus. */
  protected leaving = false;

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.leaving = true;
      return;
    }
    if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey) {
      if (event.key !== 'Shift') this.leaving = false;
      return;
    }
    if (this.leaving) {
      this.leaving = false;
      return;
    }
    event.preventDefault();
    const area = event.target as HTMLTextAreaElement;
    const change = indentChange(
      area.value,
      area.selectionStart,
      area.selectionEnd,
      indentUnit(area.value),
      event.shiftKey,
    );
    if (change) apply(area, change);
  }
}

function apply(area: HTMLTextAreaElement, change: TextChange): void {
  area.setSelectionRange(change.from, change.to);
  const done = execute(area.ownerDocument, change.insert);
  if (!done) {
    area.setRangeText(change.insert, change.from, change.to, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }
  area.setSelectionRange(change.selectionStart, change.selectionEnd);
}

/**
 * Inserts `text` over the selection (or deletes it) through the browser's editing commands.
 * Returns whether the browser did it.
 */
function execute(document: Document, text: string): boolean {
  /* eslint-disable @typescript-eslint/no-deprecated -- execCommand is the only way to edit a text area and keep its own undo history; it has no replacement yet. */
  if (typeof document.execCommand !== 'function') return false;
  return text ? document.execCommand('insertText', false, text) : document.execCommand('delete');
  /* eslint-enable @typescript-eslint/no-deprecated -- Only the two calls above. */
}
