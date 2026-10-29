import { Component } from '@angular/core';

/** The Sales Dashboard view. Phase 9 adds the charts. */
@Component({
  selector: 'crm-sales-dashboard',
  template: `<h1>Sales Dashboard</h1>
    <p>Loaded at runtime from the crm.reports plugin.</p>`,
  styles: ':host { display: block; padding: var(--mp-space-4); }',
})
export class SalesDashboard {}
