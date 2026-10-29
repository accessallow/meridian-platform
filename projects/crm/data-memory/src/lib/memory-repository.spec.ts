import { TestBed } from '@angular/core/testing';
import { coreModule, memoryStorage, StorageService } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { CustomerRepository, modelModule } from '@crm/model';
import { dataMemoryModule } from './memory-repository';

async function boot(storage: StorageService) {
  TestBed.resetTestingModule();
  const test = await createTestPlatform({
    storage,
    modules: [coreModule, modelModule, dataMemoryModule],
  });
  const repository = test.lookup.lookup(CustomerRepository);
  if (!repository) throw new Error('No repository');
  return repository;
}

describe('MemoryCustomerRepository', () => {
  it('seeds empty storage, persists every change and loads it again', async () => {
    const storage = memoryStorage();
    const repository = await boot(storage);
    expect(repository.name).toBe('IndexedDB');
    expect(repository.loaded()).toBe(false);
    await repository.load();
    await repository.load();
    expect(repository.customers()).toHaveLength(200);
    const [first, second] = repository.customers();
    if (!first || !second) throw new Error('missing');

    const created = await repository.createCustomer({
      ...first,
      name: 'Zed',
      email: 'zed@example.com',
    });
    expect(created.id).toBe('C-0201');
    await repository.saveCustomer({ ...first, city: 'Springfield' });
    await expect(repository.saveCustomer({ ...first, name: '' })).rejects.toThrow('Enter a name.');
    const order = repository.orders().find((o) => o.customerId === first.id);
    if (!order) throw new Error('no order');
    await repository.moveOrder(order.id, second.id);
    await expect(repository.moveOrder('O-none', second.id)).rejects.toThrow('No order');
    await repository.deleteCustomers([created.id, second.id]);
    expect(repository.orders().some((o) => o.customerId === second.id)).toBe(false);

    const again = await boot(storage);
    await again.refresh();
    expect(again.customers()).toHaveLength(199);
    expect(again.customers().find((c) => c.id === first.id)?.city).toBe('Springfield');
    expect(again.customers().some((c) => c.id === created.id)).toBe(false);
  });
});
