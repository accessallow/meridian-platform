# ADR 015: The CRM Studio modules

- **Status:** Accepted
- **Date:** 2026-10-30

## Context

Phase 9 builds the sample application of the specification: `crm.model`, `crm.data.memory`,
`crm.data.rest`, `crm.explorer`, `crm.editor`, `crm.navigator`, `crm.actions`, `crm.branding`, the
remote `crm.reports` plugin and the eager `crm.reports.navigatorbridge`. Each must demonstrate a
platform feature. CRM modules may talk to each other only through `crm.model`, Lookup and the
registry.

## Decision

- **One library per module.** Each module is a library in `projects/crm/<name>` with its own
  `package.json`.
  - Package names map to module ids with hyphens as dots: `@crm/data-memory` is
    `crm.data.memory`.
  - Native Federation cannot share path mappings whose names contain dots, so the package names
    use hyphens and `moduleIdOf` maps them.
  - Every CRM library depends only on platform libraries and `@crm/model`; the boundary check
    enforces it.
- **`crm.model` is API only (autoload).** It holds:
  - the types and capability tokens (`Customer`, `Order`, `Product`, `CustomerRepository`,
    `CustomerOpener`);
  - validation and the deterministic seed (mulberry32, seed 2026: 200 customers, 1,500 orders
    and 60 products). Orders fall in the three years up to the day the data is first created,
    never in the future, so the dashboard's recent months have data;
  - `SignalRepository`, the signal-backed base of both repositories.
- **Repositories.** `crm.data.memory` keeps three records (customers, orders, products) through
  `StorageService`, so the first start writes only three IndexedDB records.
  - `crm.data.rest` is disabled by default. Its service supersedes the memory repository, over a
    `RestTransport`; the default is an in-page mock server with seed 7, so the swap is visible.
  - Views read `lookupSignal(CustomerRepository)` and rebuild when it changes, which makes the
    swap live.
- **The explorer** builds nodes from repository signals.
  - A `ChildFactory` streams key lists from an `effect`. Customers sort by name, and nodes are
    reused by id.
  - Customers are `BeanNode`s over a `linkedSignal` of the repository entry, so the property sheet
    edits them live and single or multiple selection both work.
  - Customer context menus include the `Crm/Customer/Actions` folder, which `crm.actions` and
    `crm.editor` fill without the explorer knowing them.
- **Customer documents** reuse the resources stack.
  - Opening a customer writes `/CRM/Customers/<id>.customer.json`, unless it has unsaved changes,
    and opens it.
  - The MIME type `text/x-crm-customer+json` has a `CustomerDataObject`. It parses the text, puts
    the customer in its lookup (so the Navigator follows the editor too), keeps a history, and
    saves into the repository before writing the file.
  - The elements are Form (100), the platform's Source element registered as **JSON Source**
    (1000) and History (2000). The plugin adds Insights (1500).
  - `CustomerOpener` in the lookup lets Quick Search and the wizard open customers without
    depending on the editor.
- **`crm.navigator`** registers a Navigator panel for the context type `crm.Customer`. It shows
  that customer's orders and totals.
- **`crm.actions`** adds a top-level Customers menu, a CRM toolbar, and:
  - New Customer (`Ctrl+Alt+C`), also a `Templates/crm` template;
  - Delete Customer (many);
  - Export to CSV (many, with progress, cancellable, into the Output tab "Export");
  - Refresh (`Ctrl+Alt+R`);
  - an Eclipse-like key binding, and Quick Search providers for customers and orders.
- **`crm.branding`** contributes the CRM icon and exports `CRM_BRANDING` (name, version, tagline,
  logo, tokens and two string overrides), which the app boots with.
- **The `crm.reports` plugin** exposes the Sales Dashboard, a Reports options panel (`crm.reports`
  preferences), a `reports` role and the Insights element.
  - Its SVG charts have no dependency. A chart is an image with a summary label, or, when its
    bars can be clicked, a group of buttons named by label and value. The data follows as a
    visually hidden table.
  - The dashboard compares the chosen period with the one before it, and ignores orders dated
    after today. Clicking a month, status or country lists its orders; clicking a customer
    opens it through `CustomerOpener`.
  - The plugin shares `@crm/model` like the platform libraries (`sharedMappings` include
    `@crm/*`).
- **The navigator bridge** lives in the app, which bundles it: an eager module that depends on
  `crm.navigator` and `crm.reports`. It is installed from the start and activates by itself once
  the plugin is installed.
- **The Plugin Manager** lists the application's own regular modules in its Installed tab. They
  can be enabled and disabled there, but not uninstalled, which is how `crm.data.rest` is enabled.
- **The app** bundles `crm.data.rest` without depending on it. Its descriptor test excludes that
  package, because a dependency would force the module on.
- **Earlier samples stay.** The Phase 4 to 6 samples (Sample Explorer and Table, Tools › Samples,
  Sample Account) remain as demos of the platform alone.

## Consequences

- The UI libraries (explorer, editor, navigator, actions) are covered by the Playwright suite
  (`e2e/crm.spec.ts`) rather than by unit-test thresholds. The model and data libraries have
  90/80/90/90 thresholds.
- A customer document is a file copy of the repository entry. Edits made elsewhere while a
  document is open and unmodified are picked up the next time it is opened.
