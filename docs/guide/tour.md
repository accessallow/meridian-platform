# A guided tour of Meridian CRM Studio

Start the application with `npm start` and open <http://localhost:4200>. Each section names the
platform feature it shows and the module that provides it. Every step is also covered by an
end-to-end test in `e2e/crm.spec.ts`, `e2e/plugins.spec.ts` and their neighbours.

## 1. The workbench

The splash screen shows the CRM branding (`crm.branding`, ADR 013) while the modules start. The
workbench opens with the **Customers** explorer on the left and the Welcome document.

- The menu bar, toolbars, status bar and Quick Search come from the shell. Press `Alt` and a
  mnemonic letter, or `F10`, to use the menus with the keyboard.
- Drag a tab onto another area to dock it elsewhere, double-click a tab to maximise it, and use
  **Window › Reset Windows** to restore the layout. The layout persists across reloads.

## 2. Explore customers (`crm.explorer`)

Expand **CRM (IndexedDB) › Customers**. The 200 customers, 1,500 orders and 60 products are
generated deterministically (`crm.model`) and stored in IndexedDB (`crm.data.memory`).

- Expand a customer to load its orders (an async `ChildFactory`).
- Use the arrow keys, type-ahead and `Shift+F10` for the context menu.
- Rename a customer in place with `F2`.
- Delete it with `Delete`, which asks for confirmation first.
- **Drag an order onto another customer** to reassign it.
- The toolbar button **Show as table** switches to an outline view: sortable columns of segment,
  city, country, credit limit and status.

## 3. Properties and the Navigator: selection as context

Open **Window › Properties** and **Window › Navigator**, then select a customer.

- **Properties** edits the selected customer live; the explorer follows.
- **Select several customers** (`Ctrl`+click) to edit their shared properties at once.
- **The Navigator** (`crm.navigator`) shows the customer's orders and totals. It knows nothing
  about the explorer: it reads the `Customer` in the global context.

## 4. Customer documents (`crm.editor`)

Double-click a customer (or press `Enter`) to open it as a document: a MultiView with **Form**,
**JSON Source** and **History**.

- **Form** validates as you type, for example an invalid e-mail address.
- Edit a field and the tab shows a modified marker. **JSON Source** shows the same document.
- Each element has its own Undo and Redo (`Edit › Undo`).
- **History** logs each edit and save.
- **Save** with `Ctrl+S`, or **Save All** with `Ctrl+Shift+S`.
- Closing a modified document asks to Save, Discard or Cancel, and so does **File › Exit**.

## 5. Actions and wizards (`crm.actions`)

- **Customers › New Customer…** (`Ctrl+Alt+C`, or **File › New… › CRM › Customer**) runs a
  three-step wizard. Choosing **A person** replaces the Company step with Person.
- **Customers › Delete Customer** works on one or many selected customers.
- **Customers › Export to CSV** writes the selected customers to the **Output** window's
  "Export" tab, with progress in the status bar. Cancel it from the progress popup.
- **Customers › Refresh Customers** (`Ctrl+Alt+R`) reloads the data.
- Press `Ctrl+I` and type a customer name or an order id (`O-00042`) to open it from
  **Quick Search**.

## 6. Swap the data source live (`crm.data.rest`)

Open **Tools › Plugins › Installed**. **CRM Data (REST API)** is installed but disabled.

- Click **Enable**. The explorer now reads "Data: REST API" and shows other customers, from an
  in-page mock REST server.
- Its service `supersedes` the IndexedDB repository, and every view follows the lookup, with no
  reload.
- **Disable** it to switch back.

## 7. Install a plugin at runtime (`crm.reports`)

On the **Available** tab, install **CRM Reports**. It is built and served separately (port 4311)
and loaded with Native Federation.

1. The wizard previews what will be installed, then asks you to accept the licence.
2. The remote entry's integrity hash is checked before any of its code runs
   (`docs/guide/security.md`).

Without a reload, the plugin adds:

- a **Reports** menu with the **Sales Dashboard**:
  - key figures (revenue, orders, average order, open orders), each compared with the previous
    period, and a **Period** picker (last 3 to 36 months);
  - SVG charts of revenue per month (with an axis), orders per status, the top customers and
    revenue per country. Hover over or focus a bar to see its value;
  - click a month, status or country (or press `Enter` on it) to list its orders below the
    charts, and click a top customer to open it;
- an **Insights** element in every customer document, next to Form and JSON Source, which
  belong to another module;
- a **Reports** panel in **Tools › Options** (`Ctrl+Alt+S`): the dashboard's period (the same
  setting as its picker) and whether cancelled orders count;
- a **Reports** layout under **Window › Layouts**.

It also enables the eager module **crm.reports.navigatorbridge**. That module activates only
while both `crm.navigator` and `crm.reports` are enabled, and adds a **Sales Trend** panel to the
Navigator's drop-down.

Reload the page: the plugin loads again. Uninstall it from the **Installed** tab, and everything
it added disappears.

## 8. Options, theming and keys (`meridian.options`)

**Tools › Options** has:

- **Appearance:** light, dark or system theme, density, font size and high contrast;
- **Keymap:** record new shortcuts, or switch to the Eclipse-like profile;
- **General:** the language, and whether deletes ask for confirmation.

Search the options from the dialog's search box or from Quick Search. **View › Customize
Toolbars** hides and reorders toolbar buttons.

## 9. More platform services

- **File › New… › Other** creates text, JSON or Markdown files, which open in the MultiView
  editor from **Window › Files**.
- **Tools › Samples** runs a cancellable task with coloured output, counts primes in a Web
  Worker, and throws an error to show the "Unexpected exception" notification.
- The bell in the status bar opens the notification centre.
