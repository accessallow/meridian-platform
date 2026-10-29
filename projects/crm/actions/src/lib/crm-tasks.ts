import { Injector } from '@angular/core';
import { DefaultLookup } from '@meridian/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { NotificationService } from '@meridian/notifications';
import { IOProvider } from '@meridian/output';
import { isAbortError, ProgressService } from '@meridian/progress';
import { Customer, CustomerRepository } from '@crm/model';

/** One CSV field, quoted when needed. */
export function csvField(value: string | number | boolean | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Customers as CSV, with a header row. */
export function customersCsv(customers: readonly Customer[]): string {
  const columns: (keyof Customer)[] = [
    'id',
    'name',
    'kind',
    'email',
    'phone',
    'city',
    'country',
    'segment',
    'creditLimit',
    'active',
    'since',
  ];
  return [
    columns.join(','),
    ...customers.map((c) => columns.map((k) => csvField(c[k])).join(',')),
  ].join('\n');
}

function repositoryOf(injector: Injector): CustomerRepository {
  const repository = injector.get(DefaultLookup).lookup(CustomerRepository);
  if (!repository) throw new Error('No customer repository is enabled.');
  return repository;
}

/** Delete Customer: asks, then deletes the customers and their orders. */
export async function deleteCustomers(
  injector: Injector,
  customers: readonly Customer[],
): Promise<void> {
  const [first] = customers;
  const answer = await injector
    .get(DialogDisplayer)
    .notify(
      new NotifyDescriptor.Confirmation(
        customers.length === 1 && first
          ? `Delete the customer "${first.name}" and its orders?`
          : `Delete these ${String(customers.length)} customers and their orders?`,
        { title: 'Delete Customer', optionType: 'yesNo' },
      ),
    );
  if (answer !== 'yes') return;
  await repositoryOf(injector).deleteCustomers(customers.map((c) => c.id));
}

/**
 * Export to CSV: writes the customers to the Output tab "Export" as CSV, one row at a time with
 * progress, cancellable from the status bar.
 */
export async function exportCustomers(
  injector: Injector,
  customers: readonly Customer[],
  rowDelayMs = 8,
): Promise<void> {
  const io = injector.get(IOProvider).getIO('Export');
  const notifications = injector.get(NotificationService);
  io.select();
  io.out.println(`\u001b[1mExporting ${String(customers.length)} customers…\u001b[0m`);
  const rows = customersCsv(customers).split('\n');
  try {
    await injector.get(ProgressService).run(
      'Export to CSV',
      async (handle) => {
        for (const [i, row] of rows.entries()) {
          handle.signal.throwIfAborted();
          io.out.println(row);
          handle.progress(`Row ${String(i)} of ${String(rows.length - 1)}`, i);
          if (rowDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, rowDelayMs));
        }
      },
      { cancellable: true, units: rows.length - 1 },
    );
    io.out.println(`\u001b[32mExported ${String(customers.length)} customers.\u001b[0m`);
    notifications.notify({
      title: 'Export finished',
      detail: `${String(customers.length)} customers written to the Output tab "Export".`,
      category: 'success',
      actions: [
        {
          label: 'Show Output',
          perform: () => {
            io.select();
          },
        },
      ],
    });
  } catch (error) {
    if (!isAbortError(error)) throw error;
    io.err.println('Export cancelled.');
    notifications.notify({ title: 'Export cancelled', category: 'warning' });
  }
}

/** Refresh: reloads the data from the repository's source. */
export async function refreshCustomers(injector: Injector): Promise<void> {
  await repositoryOf(injector).refresh();
  injector.get(NotificationService).notify({ title: 'Customers refreshed', priority: 'low' });
}
