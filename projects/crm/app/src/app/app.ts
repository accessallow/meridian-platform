import { Component } from '@angular/core';

/**
 * Root component of Meridian CRM Studio.
 *
 * Phase 0 placeholder: the platform shell (`bootstrapMeridian`) replaces it in a later phase.
 */
@Component({
  selector: 'crm-root',
  template: `
    <main class="placeholder">
      <h1>Meridian CRM Studio</h1>
      <p>The platform is being assembled. The workbench appears here once the shell is built.</p>
    </main>
  `,
  styles: `
    .placeholder {
      display: grid;
      place-content: center;
      min-height: 100vh;
      text-align: center;
    }
  `,
})
export class App {}
