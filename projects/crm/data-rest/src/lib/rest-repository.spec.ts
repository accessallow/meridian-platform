import { coreModule, ModuleManager } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { dataMemoryModule } from '@crm/data-memory';
import { CustomerRepository, modelModule } from '@crm/model';
import { dataRestModule, MockRestServer, REST_TRANSPORT } from './rest-repository';

describe('crm.data.rest', () => {
  it('is disabled by default and, enabled, supersedes the IndexedDB repository live', async () => {
    const test = await createTestPlatform({
      modules: [coreModule, modelModule, dataMemoryModule, dataRestModule],
      providers: [{ provide: REST_TRANSPORT, useValue: new MockRestServer(0) }],
    });
    const current = test.lookup.result(CustomerRepository).first;
    expect(current()?.name).toBe('IndexedDB');
    await test.inject(ModuleManager).enable('crm.data.rest');
    expect(current()?.name).toBe('REST API');
    await test.inject(ModuleManager).disable('crm.data.rest');
    expect(current()?.name).toBe('IndexedDB');
  });

  it('reads and writes through the REST transport', async () => {
    const server = new MockRestServer(0);
    const test = await createTestPlatform({
      modules: [coreModule, modelModule, dataRestModule],
      providers: [{ provide: REST_TRANSPORT, useValue: server }],
    });
    await test.inject(ModuleManager).enable('crm.data.rest');
    const repository = test.lookup.lookup(CustomerRepository);
    if (!repository) throw new Error('missing');
    await repository.load();
    const [first, second] = repository.customers();
    if (!first || !second) throw new Error('missing');
    await repository.saveCustomer({ ...first, city: 'Remote' });
    const order = repository.orders()[0];
    if (!order) throw new Error('missing');
    await repository.moveOrder(order.id, second.id);
    await repository.deleteCustomers([second.id]);
    await repository.refresh();
    expect(repository.customers().find((c) => c.id === first.id)?.city).toBe('Remote');
    expect(repository.customers().some((c) => c.id === second.id)).toBe(false);
    await expect(server.request('GET', '/api/nothing')).rejects.toThrow('404');
  });
});
