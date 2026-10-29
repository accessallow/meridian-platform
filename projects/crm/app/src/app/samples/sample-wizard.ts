import { inject, signal } from '@angular/core';
import { WizardDescriptor } from '@meridian/dialogs';
import { NotificationService } from '@meridian/notifications';
import { WindowManager } from '@meridian/windows';
import { Account, sampleData } from './sample-nodes';
import type { AccountDraft } from './sample-wizard-panels';

const panels = () => import('./sample-wizard-panels');

let created = 0;

/** Waits `ms`, rejecting with the signal's reason if it aborts first. */
function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    });
  });
}

/** The account a finished draft describes. */
export function accountFromDraft(draft: AccountDraft, id: string): Account {
  return {
    id,
    name:
      draft.kind === 'business'
        ? draft.company.trim()
        : `${draft.firstName.trim()} ${draft.lastName.trim()}`,
    industry: draft.kind === 'business' ? draft.industry : 'retail',
    revenue: Number(draft.revenue || 0),
    active: draft.active,
    since: new Date(),
    color: '#336699',
  };
}

/**
 * The Sample Account template of File › New…: account type, then company or person details
 * (a branch), then sales figures. Finishing adds the account to the Sample Explorer's
 * Accounts folder. Runs in the `crm.studio` injection context.
 */
export function sampleAccountWizard(): WizardDescriptor<Account> {
  const notifications = inject(NotificationService);
  const windows = inject(WindowManager);
  const draft = signal<AccountDraft>({
    kind: 'business',
    company: '',
    industry: 'software',
    firstName: '',
    lastName: '',
    revenue: '',
    active: true,
  });
  const inputs = { draft };
  return new WizardDescriptor({
    title: 'New Sample Account',
    panels: () => [
      {
        id: 'kind',
        title: 'Account Type',
        component: () => panels().then((m) => m.AccountKindPanel),
        inputs,
      },
      draft().kind === 'business'
        ? {
            id: 'company',
            title: 'Company',
            component: () => panels().then((m) => m.AccountCompanyPanel),
            inputs,
            validate: () => (draft().company.trim() ? null : 'Enter the company name.'),
          }
        : {
            id: 'person',
            title: 'Person',
            component: () => panels().then((m) => m.AccountPersonPanel),
            inputs,
            validate: () =>
              draft().firstName.trim() && draft().lastName.trim()
                ? null
                : 'Enter the first and last name.',
          },
      {
        id: 'sales',
        title: 'Sales',
        component: () => panels().then((m) => m.AccountSalesPanel),
        inputs,
        validate: () => {
          const revenue = Number(draft().revenue || 0);
          return Number.isFinite(revenue) && revenue >= 0 ? null : 'Revenue cannot be negative.';
        },
      },
    ],
    finish: async (progress) => {
      progress.report('Checking the account…', 0.2);
      await delay(300, progress.signal);
      progress.report('Creating the account…', 0.7);
      await delay(300, progress.signal);
      const account = accountFromDraft(draft(), `N-${String(++created)}`);
      sampleData().accounts.addAccounts([account]);
      notifications.notify({
        title: 'Account created',
        detail: `${account.name} was added to Accounts.`,
        category: 'success',
        actions: [
          {
            label: 'Show Sample Explorer',
            perform: () => windows.open('crm.sampleExplorer').then(() => undefined),
          },
        ],
      });
      return account;
    },
  });
}
