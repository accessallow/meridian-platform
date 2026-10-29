const FOCUSABLE = [
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'button',
  'a[href]',
  '[tabindex]',
  '[contenteditable="true"]',
].join(', ');

/**
 * Focuses the first enabled, tabbable element inside `container`, in document order. Returns
 * whether one was found.
 */
export function focusFirstField(container: HTMLElement): boolean {
  for (const element of container.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    if (element.tabIndex < 0 || element.matches(':disabled') || element.closest('[inert]'))
      continue;
    element.focus();
    return true;
  }
  return false;
}
