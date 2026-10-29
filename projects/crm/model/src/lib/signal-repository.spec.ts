import { RepositoryChange, SignalRepository } from './signal-repository';
import { SeedData, seedData } from './seed';

class TestRepository extends SignalRepository {
  readonly name = 'Test';
  readonly changes: RepositoryChange['kind'][] = [];
  fetched = 0;

  protected fetchAll(): Promise<SeedData> {
    this.fetched++;
    return Promise.resolve(seedData(1, { customers: 3, orders: 6, products: 2 }));
  }

  protected store(change: RepositoryChange): Promise<void> {
    this.changes.push(change.kind);
    return Promise.resolve();
  }
}

describe('SignalRepository', () => {
  it('loads once, and keeps its signals in step with every change', async () => {
    const repository = new TestRepository();
    expect(repository.loaded()).toBe(false);
    await Promise.all([repository.load(), repository.load()]);
    expect(repository.fetched).toBe(1);
    expect(repository.loaded()).toBe(true);
    expect(repository.customers()).toHaveLength(3);
    expect(repository.products()).toHaveLength(2);
    const [first, second] = repository.customers();
    if (!first || !second) throw new Error('missing');

    const created = await repository.createCustomer({ ...first, name: 'New' });
    expect(created.id).toBe('C-0004');
    expect(repository.customers()).toHaveLength(4);
    await repository.saveCustomer({ ...first, name: 'Renamed' });
    expect(repository.customers().find((c) => c.id === first.id)?.name).toBe('Renamed');
    await expect(repository.saveCustomer({ ...first, email: 'bad' })).rejects.toThrow('e-mail');

    const order = repository.orders()[0];
    if (!order) throw new Error('missing');
    await repository.moveOrder(order.id, created.id);
    expect(repository.orders().find((o) => o.id === order.id)?.customerId).toBe(created.id);
    await expect(repository.moveOrder('nope', created.id)).rejects.toThrow('No order nope');

    await repository.deleteCustomers([created.id]);
    expect(repository.customers()).toHaveLength(3);
    expect(repository.orders().some((o) => o.customerId === created.id)).toBe(false);
    expect(repository.changes).toEqual(['customer', 'customer', 'order', 'deleteCustomers']);

    await repository.refresh();
    expect(repository.fetched).toBe(2);
  });
});
