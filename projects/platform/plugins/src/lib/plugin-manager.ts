import { Component, computed, inject, signal } from '@angular/core';
import { ModuleManager } from '@meridian/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { Button, IconButton } from '@meridian/ui';
import { PluginEntry } from './catalog';
import { installWizard } from './install-wizard';
import { PluginService } from './plugin-service';

type Tab = 'available' | 'installed' | 'updates';

/**
 * The Plugin Manager (Tools › Plugins): Available, Installed and Updates tabs over the
 * allow-listed catalogues. Installing runs a wizard with the dependency preview and the licence
 * step; installed plugins can be enabled, disabled, updated and uninstalled without a reload.
 */
@Component({
  selector: 'mp-plugin-manager',
  imports: [Button, IconButton],
  template: `
    <div class="bar">
      <div class="tabs" role="tablist" aria-label="Plugins">
        @for (t of tabs; track t.id) {
          <button
            type="button"
            role="tab"
            class="tab"
            [id]="'mp-plugins-tab-' + t.id"
            aria-controls="mp-plugins-panel"
            [attr.aria-selected]="tab() === t.id"
            [tabindex]="tab() === t.id ? 0 : -1"
            (click)="tab.set(t.id)"
          >
            {{ t.label }} ({{ count(t.id) }})
          </button>
        }
      </div>
      <button
        mpIconButton
        type="button"
        icon="refresh"
        label="Reload catalogues"
        [disabled]="service.loading()"
        (click)="reload()"
      ></button>
    </div>
    <div
      id="mp-plugins-panel"
      class="panel"
      role="tabpanel"
      [attr.aria-labelledby]="'mp-plugins-tab-' + tab()"
    >
      @if (error(); as message) {
        <p class="error" role="alert">{{ message }}</p>
      }
      @if (service.loading()) {
        <p class="muted">Reading the catalogues…</p>
      }
      <table>
        <thead>
          <tr>
            <th scope="col">Plugin</th>
            <th scope="col">Version</th>
            <th scope="col">Status</th>
            <th scope="col"><span class="cdk-visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          @for (plugin of rows(); track plugin.id) {
            <tr>
              <th scope="row">
                <div>{{ plugin.displayName }}</div>
                <div class="muted">{{ plugin.description }}</div>
                <div class="muted small">
                  {{ plugin.id }} · {{ plugin.licence.name }}
                  @if (plugin.provider) {
                    · {{ plugin.provider }}
                  }
                </div>
              </th>
              <td>{{ versionOf(plugin) }}</td>
              <td>{{ statusOf(plugin) }}</td>
              <td class="actions">
                @switch (tab()) {
                  @case ('available') {
                    <button mpButton type="button" [disabled]="busy()" (click)="install(plugin)">
                      Install
                    </button>
                  }
                  @case ('installed') {
                    @if (modules.isEnabled(plugin.id)) {
                      <button mpButton type="button" [disabled]="busy()" (click)="disable(plugin)">
                        Disable
                      </button>
                    } @else {
                      <button mpButton type="button" [disabled]="busy()" (click)="enable(plugin)">
                        Enable
                      </button>
                    }
                    @if (isPlugin(plugin)) {
                      <button
                        mpButton
                        type="button"
                        [disabled]="busy()"
                        (click)="uninstall(plugin)"
                      >
                        Uninstall
                      </button>
                    }
                  }
                  @case ('updates') {
                    <button mpButton type="button" [disabled]="busy()" (click)="update(plugin)">
                      Update
                    </button>
                  }
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="4" class="muted">{{ emptyText() }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (service.problems().length) {
        <details>
          <summary>Catalogue problems ({{ service.problems().length }})</summary>
          <ul>
            @for (problem of service.problems(); track problem) {
              <li>{{ problem }}</li>
            }
          </ul>
        </details>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
      background: var(--mp-color-surface);
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-inline: var(--mp-space-3);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .tabs {
      display: flex;
    }
    .tab {
      padding: var(--mp-space-2) var(--mp-space-3);
      font: inherit;
      color: var(--mp-color-text-muted);
      background: transparent;
      border: 0;
      border-block-end: 2px solid transparent;
    }
    .tab[aria-selected='true'] {
      color: var(--mp-color-text);
      border-block-end-color: var(--mp-color-accent);
    }
    .panel {
      flex: 1;
      overflow: auto;
      padding: var(--mp-space-3) var(--mp-space-4);
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: var(--mp-space-2) var(--mp-space-3);
      text-align: start;
      vertical-align: top;
      font-weight: normal;
      border-block-end: 1px solid var(--mp-color-border);
    }
    thead th {
      font-weight: 600;
    }
    .actions {
      white-space: nowrap;
      text-align: end;
    }
    .actions button + button {
      margin-inline-start: var(--mp-space-2);
    }
    .muted {
      color: var(--mp-color-text-muted);
    }
    .small {
      font-size: var(--mp-font-size-small);
    }
    .error {
      color: var(--mp-color-danger);
    }
  `,
})
export class PluginManager {
  protected readonly service = inject(PluginService);
  protected readonly modules = inject(ModuleManager);
  private readonly dialogs = inject(DialogDisplayer);
  protected readonly tabs: readonly { id: Tab; label: string }[] = [
    { id: 'available', label: 'Available' },
    { id: 'installed', label: 'Installed' },
    { id: 'updates', label: 'Updates' },
  ];

  /** The selected tab. */
  readonly tab = signal<Tab>('available');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  protected readonly rows = computed((): readonly PluginEntry[] => {
    switch (this.tab()) {
      case 'available':
        return this.service.available();
      case 'installed':
        return [...this.service.installed(), ...this.service.bundled()];
      case 'updates':
        return this.service.updates();
    }
  });

  protected readonly emptyText = computed(() => {
    switch (this.tab()) {
      case 'available':
        return 'No plugins are available.';
      case 'installed':
        return 'No plugins are installed.';
      case 'updates':
        return 'Every plugin is up to date.';
    }
  });

  constructor() {
    void this.reload();
  }

  protected count(tab: Tab): number {
    if (tab === 'available') return this.service.available().length;
    if (tab === 'installed') return this.service.installed().length + this.service.bundled().length;
    return this.service.updates().length;
  }

  protected isPlugin(plugin: PluginEntry): boolean {
    return this.service.installed().some((p) => p.id === plugin.id);
  }

  protected versionOf(plugin: PluginEntry): string {
    if (this.tab() !== 'updates') return plugin.version;
    const installed = this.service.installed().find((p) => p.id === plugin.id);
    return `${installed?.version ?? '?'} → ${plugin.version}`;
  }

  protected statusOf(plugin: PluginEntry): string {
    const failure = this.service.loadFailures().get(plugin.id);
    if (failure) return `Failed to load: ${failure}`;
    const state = this.modules.state(plugin.id);
    if (state === null) return 'Not installed';
    return this.modules.isEnabled(plugin.id) ? 'Enabled' : 'Disabled';
  }

  async reload(): Promise<void> {
    await this.run(() => this.service.refresh());
  }

  async install(plugin: PluginEntry): Promise<void> {
    await this.dialogs.runWizard(installWizard(this.service, plugin.id));
  }

  async enable(plugin: PluginEntry): Promise<void> {
    await this.run(() => this.service.enable(plugin.id));
  }

  async disable(plugin: PluginEntry): Promise<void> {
    await this.run(async () => {
      if (!(await this.service.disable(plugin.id)))
        this.error.set(`${plugin.displayName} stays enabled.`);
    });
  }

  async uninstall(plugin: PluginEntry): Promise<void> {
    const answer = await this.dialogs.notify(
      new NotifyDescriptor.Confirmation(`Uninstall ${plugin.displayName}?`, {
        title: 'Uninstall Plugin',
        optionType: 'yesNo',
      }),
    );
    if (answer !== 'yes') return;
    await this.run(() => this.service.uninstall(plugin.id).then(() => undefined));
  }

  async update(plugin: PluginEntry): Promise<void> {
    await this.run(() => this.service.update(plugin.id));
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await work();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }
}
