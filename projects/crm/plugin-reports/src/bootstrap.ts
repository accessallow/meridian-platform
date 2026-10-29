/**
 * The plugin has no page of its own: CRM Studio loads its `./plugin` module through Native
 * Federation. Serving it alone shows this hint.
 */
document.body.textContent =
  'The crm.reports plugin. Install it from Tools › Plugins in Meridian CRM Studio.';

export {};
