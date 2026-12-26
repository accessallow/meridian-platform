// Violation: one sample application importing another (and undeclared).
import { customer } from '@crm/model';

export const missionToCrm = customer;
