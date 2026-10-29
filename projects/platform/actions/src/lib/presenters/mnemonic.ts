import { Component, computed, input } from '@angular/core';

/** A label split around its mnemonic character. */
export interface MnemonicLabel {
  /** The label without markers. */
  readonly text: string;
  /** The mnemonic character, upper case, or `null`. */
  readonly mnemonic: string | null;
  /** Index of the mnemonic in `text`, or -1. */
  readonly index: number;
}

/** Parses `'Save &As…'`: `&` marks the next character as mnemonic, `&&` is a literal `&`. */
export function parseMnemonic(label: string): MnemonicLabel {
  let text = '';
  let index = -1;
  for (let i = 0; i < label.length; i++) {
    const ch = label.charAt(i);
    if (ch === '&' && i + 1 < label.length) {
      const next = label.charAt(i + 1);
      if (next === '&') {
        text += '&';
      } else if (index === -1) {
        index = text.length;
        text += next;
      } else {
        text += next;
      }
      i++;
    } else {
      text += ch;
    }
  }
  return { text, index, mnemonic: index === -1 ? null : text.charAt(index).toUpperCase() };
}

/** Renders a label with its mnemonic character underlined. */
@Component({
  selector: 'mp-mnemonic-label',
  // Kept on one line: whitespace between the parts would render as spaces inside the word.
  // prettier-ignore
  template: `{{ parts().before }}@if (parts().mnemonic) {<span class="mp-mnemonic">{{ parts().mnemonic }}</span>}{{ parts().after }}`,
})
export class MnemonicLabelText {
  readonly label = input.required<string>();

  protected readonly parts = computed(() => {
    const { text, index } = parseMnemonic(this.label());
    return index === -1
      ? { before: text, mnemonic: '', after: '' }
      : {
          before: text.slice(0, index),
          mnemonic: text.charAt(index),
          after: text.slice(index + 1),
        };
  });
}
