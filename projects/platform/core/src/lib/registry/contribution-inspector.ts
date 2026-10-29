import { Component, computed, inject, signal } from '@angular/core';
import { ContributionRegistry } from './contribution-registry';
import { ResolvedEntry } from './layer';

/**
 * Developer view of the merged registry: every folder, its visible entries in order, and which
 * modules contributed each one. The equivalent of browsing the System FileSystem in NetBeans.
 * The window system registers it as a view when the platform runs with `debug: true`.
 */
@Component({
  selector: 'mp-contribution-inspector',
  template: `
    <label class="filter">
      Filter
      <input type="search" [value]="filter()" (input)="onFilter($event)" />
    </label>
    @for (folder of folders(); track folder.path) {
      <section [attr.aria-label]="folder.path">
        <h3>{{ folder.path }}</h3>
        @if (folder.entries.length === 0) {
          <p class="empty">No visible entries.</p>
        } @else {
          <table>
            <thead>
              <tr>
                <th scope="col">Id</th>
                <th scope="col">Position</th>
                <th scope="col">Contributed by</th>
                <th scope="col">Link to</th>
                <th scope="col">Instance</th>
                <th scope="col">Attributes</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of folder.entries; track entry.id) {
                <tr>
                  <td>{{ entry.id }}</td>
                  <td>{{ entry.position ?? '' }}</td>
                  <td>{{ entry.contributors.join(', ') }}</td>
                  <td>{{ entry.ref ?? '' }}</td>
                  <td>{{ entry.hasInstance ? 'lazy' : '' }}</td>
                  <td>
                    <code>{{ attributes(entry) }}</code>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      </section>
    } @empty {
      <p class="empty">No folders match.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      font: inherit;
    }
    .filter {
      display: inline-flex;
      gap: 0.5em;
      margin-block-end: 0.5em;
    }
    table {
      border-collapse: collapse;
      inline-size: 100%;
    }
    th,
    td {
      padding: 0.125em 0.5em;
      text-align: start;
      vertical-align: top;
    }
    h3 {
      margin-block: 0.75em 0.25em;
      font-size: 1em;
    }
    .empty {
      opacity: 0.7;
    }
  `,
})
export class ContributionInspector {
  private readonly registry = inject(ContributionRegistry);

  /** Shows only folders whose path, or one of whose entry ids, contains this text. */
  readonly filter = signal('');

  protected readonly folders = computed(() => {
    const text = this.filter().trim().toLowerCase();
    return this.registry
      .paths()
      .map((path) => ({ path, entries: this.registry.folder(path).entries() }))
      .filter(
        ({ path, entries }) =>
          !text ||
          path.toLowerCase().includes(text) ||
          entries.some((e) => e.id.toLowerCase().includes(text)),
      );
  });

  protected onFilter(event: Event): void {
    this.filter.set((event.target as HTMLInputElement).value);
  }

  protected attributes(entry: ResolvedEntry): string {
    return Object.keys(entry.attrs).length ? JSON.stringify(entry.attrs) : '';
  }
}
