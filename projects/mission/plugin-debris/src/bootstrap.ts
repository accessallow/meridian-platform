/**
 * The plugin has no page of its own: Mission Control loads its `./plugin` module through Native
 * Federation. Serving it alone shows this hint.
 */
document.body.textContent =
  'The mc.debris plugin. Install it from Tools › Plugins in Meridian Mission Control.';

export {};
