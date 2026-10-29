import { ActionDefinition } from '@meridian/actions';

/**
 * A reference to an action in a node's menu ({@link Node.actions}):
 *
 * - an action id, such as `'crm.customer.delete'` (the action must be registered);
 * - an {@link ActionDefinition};
 * - `{ folder }`, the actions of a registry folder, such as `'Loaders/text/x-customer/Actions'`,
 *   inlined in place;
 * - `null`, a separator.
 *
 * Actions run against the global context, which holds the selected nodes and their lookups
 * while the explorer view showing them is active.
 */
export type ActionRef = string | ActionDefinition | { readonly folder: string } | null;
