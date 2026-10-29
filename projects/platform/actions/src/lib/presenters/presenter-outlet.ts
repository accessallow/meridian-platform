import { NgComponentOutlet } from '@angular/common';
import { Component, computed, input, resource } from '@angular/core';
import { PresenterLoader } from '../action';

/** Loads and renders a custom presenter component. */
@Component({
  selector: 'mp-presenter-outlet',
  imports: [NgComponentOutlet],
  template: `
    @if (component(); as type) {
      <ng-container *ngComponentOutlet="type; inputs: inputs()" />
    }
  `,
  host: { style: 'display: contents' },
})
export class PresenterOutlet {
  readonly load = input.required<PresenterLoader>();
  readonly inputs = input<Record<string, unknown>>({});

  private readonly loaded = resource({
    params: () => this.load(),
    loader: async ({ params }) => params(),
  });

  protected readonly component = computed(() =>
    this.loaded.hasValue() ? this.loaded.value() : null,
  );
}
