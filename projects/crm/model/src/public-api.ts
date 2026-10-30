/*
 * Public API surface of @crm/model.
 */

export { modelModule } from './lib/model-module';
export {
  Customer,
  CUSTOMER_ACTIONS_FOLDER,
  CUSTOMER_LIST_ACTIONS_FOLDER,
  CUSTOMER_MIME_TYPE,
  CustomerOpener,
  CustomerRepository,
  isCustomer,
  money,
  Order,
  ORDER_ACTIONS_FOLDER,
  orderTotal,
  Product,
  validateCustomer,
  type CustomerDraft,
  type OrderLine,
} from './lib/model';
export { random, seedData, type SeedData } from './lib/seed';
export { SignalRepository, type RepositoryChange } from './lib/signal-repository';
