import { computed, Directive, ElementRef, inject, input } from '@angular/core';
import { parseMnemonic } from '@meridian/actions';

/**
 * Marks a dialog button with the mnemonic of its label (`'&Yes'`): `aria-keyshortcuts` tells
 * assistive technology, and {@link DialogMnemonics} presses it on Alt and the letter. Render the
 * label with `<mp-mnemonic-label>` to underline the letter.
 */
@Directive({
  selector: 'button[mpMnemonic]',
  host: {
    '[attr.data-mp-mnemonic]': 'letter()',
    '[attr.aria-keyshortcuts]': 'letter() ? "Alt+" + letter() : null',
  },
})
export class MnemonicButton {
  /** The label, with `&` before the mnemonic letter. */
  readonly mpMnemonic = input.required<string>();

  protected readonly letter = computed(() => parseMnemonic(this.mpMnemonic()).mnemonic);
}

/**
 * Presses the enabled {@link MnemonicButton} inside its host on Alt and the button's letter. The
 * dialog is modal, so other Alt and letter keys stop here too and never open the menu bar
 * behind it.
 */
@Directive({
  selector: '[mpDialogMnemonics]',
  host: { '(keydown)': 'onKeydown($event)' },
})
export class DialogMnemonics {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected onKeydown(event: KeyboardEvent): void {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // The physical key, so that it works where Alt changes the character.
    const letter = /^Key([A-Z])$/.exec(event.code)?.[1];
    if (!letter) return;
    event.stopPropagation();
    const button = [
      ...this.host.querySelectorAll<HTMLButtonElement>(`button[data-mp-mnemonic="${letter}"]`),
    ].find((b) => !b.disabled);
    if (!button) return;
    event.preventDefault();
    button.click();
  }
}
