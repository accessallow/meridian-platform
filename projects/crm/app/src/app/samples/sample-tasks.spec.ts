import { countPrimes } from './sample-tasks';
import { accountFromDraft } from './sample-wizard';
import { AccountDraft } from './sample-wizard-panels';

const draft: AccountDraft = {
  kind: 'business',
  company: ' Initrode ',
  industry: 'energy',
  firstName: 'Ada',
  lastName: 'Lovelace',
  revenue: '12',
  active: false,
};

describe('samples', () => {
  it('counts primes', () => {
    expect(countPrimes(100)).toBe(25);
    expect(countPrimes(2)).toBe(0);
  });

  it('turns a wizard draft into an account', () => {
    expect(accountFromDraft(draft, 'N-1')).toMatchObject({
      id: 'N-1',
      name: 'Initrode',
      industry: 'energy',
      revenue: 12,
      active: false,
    });
    expect(accountFromDraft({ ...draft, kind: 'person', revenue: '' }, 'N-2')).toMatchObject({
      name: 'Ada Lovelace',
      industry: 'retail',
      revenue: 0,
    });
  });
});
