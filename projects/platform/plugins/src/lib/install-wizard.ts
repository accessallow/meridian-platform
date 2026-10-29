import { Component, input, signal, WritableSignal } from '@angular/core';
import { WizardDescriptor } from '@meridian/dialogs';
import { InstallPlan, PluginService } from './plugin-service';

/** The first panel: what will be installed and enabled, or why it cannot be. */
@Component({
  selector: 'mp-install-plan-panel',
  template: `
    <p>These plugins will be installed and enabled:</p>
    <ul>
      @for (plugin of plan().plugins; track plugin.id) {
        <li>
          <strong>{{ plugin.displayName }}</strong> {{ plugin.version }}
          <span class="id">({{ plugin.id }})</span>
        </li>
      }
    </ul>
    @if (plan().enables.length) {
      <p>These installed modules will be enabled too:</p>
      <ul>
        @for (id of plan().enables; track id) {
          <li>{{ id }}</li>
        }
      </ul>
    }
    @if (plan().problems.length) {
      <p class="problem">The plugin cannot be installed:</p>
      <ul class="problem">
        @for (problem of plan().problems; track problem) {
          <li>{{ problem }}</li>
        }
      </ul>
    }
  `,
  styles: `
    ul {
      margin-block: var(--mp-space-2) var(--mp-space-4);
    }
    .id {
      color: var(--mp-color-text-muted);
    }
    .problem {
      color: var(--mp-color-danger);
    }
  `,
})
export class InstallPlanPanel {
  readonly plan = input.required<InstallPlan>();
}

/** The second panel: every licence, and the acceptance. */
@Component({
  selector: 'mp-licence-panel',
  template: `
    @for (plugin of plan().plugins; track plugin.id) {
      <section>
        <h4>{{ plugin.displayName }}: {{ plugin.licence.name }}</h4>
        @if (plugin.licence.text; as terms) {
          <pre tabindex="0" [attr.aria-label]="plugin.displayName + ' licence'">{{ terms }}</pre>
        }
        @if (plugin.licence.url; as url) {
          <a [href]="url" target="_blank" rel="noopener">{{ url }}</a>
        }
      </section>
    }
    <label>
      <input type="checkbox" [checked]="accepted()()" (change)="accept($event)" />
      I accept the terms of the licence agreements
    </label>
  `,
  styles: `
    h4 {
      margin: 0 0 var(--mp-space-2);
      font-size: inherit;
    }
    pre {
      max-block-size: 140px;
      overflow: auto;
      padding: var(--mp-space-2);
      font-family: var(--mp-font-family-mono);
      font-size: var(--mp-font-size-small);
      white-space: pre-wrap;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-border);
    }
    section {
      margin-block-end: var(--mp-space-4);
    }
  `,
})
export class LicencePanel {
  readonly plan = input.required<InstallPlan>();
  readonly accepted = input.required<WritableSignal<boolean>>();

  protected accept(event: Event): void {
    this.accepted().set((event.target as HTMLInputElement).checked);
  }
}

/** The install wizard: the resolution preview, the licences, then installing with progress. */
export function installWizard(service: PluginService, id: string): WizardDescriptor<string> {
  const plan = service.plan(id);
  const accepted = signal(false);
  const name = plan.plugins.at(-1)?.displayName ?? id;
  return new WizardDescriptor<string>({
    title: `Install ${name}`,
    width: '600px',
    panels: () => [
      {
        id: 'plan',
        title: 'Plugins to Install',
        component: () => InstallPlanPanel,
        inputs: { plan },
        validate: () => (plan.problems.length ? 'Resolve the problems first.' : null),
      },
      {
        id: 'licence',
        title: 'Licence Agreements',
        component: () => LicencePanel,
        inputs: { plan, accepted },
        validate: () => (accepted() ? null : 'Accept the licence agreements to continue.'),
      },
    ],
    finish: async (progress) => {
      await service.install(id, (message, fraction) => {
        progress.report(message, fraction);
      });
      return id;
    },
  });
}
