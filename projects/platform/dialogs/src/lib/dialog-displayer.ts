import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { inject, Injectable } from '@angular/core';
import type { DialogFrameData } from './dialog-frame';
import { DialogDescriptor, DialogResult, NotifyDescriptor } from './notify-descriptor';
import { WizardDescriptor } from './wizard';
import type { WizardFrameData, WizardOutcome } from './wizard-frame';

let nextId = 0;

/**
 * Shows modal dialogs and wizards: the `DialogDisplayer` equivalent. The dialog code loads on
 * first use. Dialogs are CDK dialogs:
 * they trap the focus, restore it on close, and are announced as `dialog` (or `alertdialog` for
 * warnings, errors and questions) labelled by their title.
 *
 * @example
 * const answer = await displayer.notify(
 *   new NotifyDescriptor.Confirmation('Delete "Acme"?', { optionType: 'yesNo' }),
 * );
 * if (answer === 'yes') …
 */
@Injectable({ providedIn: 'root' })
export class DialogDisplayer {
  private readonly dialog = inject(Dialog);

  /** Shows `descriptor` and resolves with the button that closed it, or `'closed'` for Escape. */
  async notify(descriptor: NotifyDescriptor): Promise<DialogResult> {
    const id = `mp-dialog-${String(++nextId)}`;
    const data: DialogFrameData = {
      descriptor,
      titleId: `${id}-title`,
      bodyId: `${id}-body`,
    };
    const alert = ['warning', 'error', 'question'].includes(descriptor.messageType);
    const custom = descriptor instanceof DialogDescriptor;
    const { DialogFrame } = await import('./dialog-frame');
    const ref = this.dialog.open<DialogResult, DialogFrameData>(DialogFrame, {
      data,
      role: alert ? 'alertdialog' : 'dialog',
      ariaLabelledBy: data.titleId,
      ariaDescribedBy: custom ? null : data.bodyId,
      ariaModal: true,
      disableClose: true,
      // Custom content loads lazily and focuses its first field itself.
      autoFocus: custom ? 'dialog' : 'first-tabbable',
      restoreFocus: true,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-dark-backdrop',
      panelClass: 'mp-dialog-panel',
      width: custom ? descriptor.width : '420px',
      maxWidth: '90vw',
    });
    return (await closed(ref)) ?? 'closed';
  }

  /**
   * Runs `wizard`. Resolves with the value its finish returned, or `null` if the user
   * cancelled.
   */
  async runWizard<R>(wizard: WizardDescriptor<R>): Promise<R | null> {
    const id = `mp-wizard-${String(++nextId)}`;
    const { WizardFrame } = await import('./wizard-frame');
    const ref = this.dialog.open<WizardOutcome, WizardFrameData>(WizardFrame, {
      data: { wizard, titleId: `${id}-title` },
      role: 'dialog',
      ariaLabelledBy: `${id}-title`,
      ariaModal: true,
      disableClose: true,
      autoFocus: 'dialog',
      restoreFocus: true,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-dark-backdrop',
      panelClass: 'mp-dialog-panel',
      width: wizard.width,
      maxWidth: '95vw',
    });
    const outcome = await closed(ref);
    return outcome?.finished ? (outcome.value as R) : null;
  }

  /** Closes every open dialog and wizard, as if the user pressed Escape. */
  closeAll(): void {
    this.dialog.closeAll();
  }
}

function closed<R>(ref: DialogRef<R>): Promise<R | undefined> {
  return new Promise((resolve) => {
    ref.closed.subscribe(resolve);
  });
}
