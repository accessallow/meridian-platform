// Violation: platform code importing application code (and undeclared).
import { customer } from '@crm/model';

export const platformToCrm = customer;
