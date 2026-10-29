import { NgComponentOutlet } from '@angular/common';
import { Component, computed, inject, input, resource, Type } from '@angular/core';
import { ModuleManager } from '../module/module-manager';
import { ResolvedEntry } from './layer';

/**
 * Renders the component a registry entry contributes. The entry's `instance` must produce a
 * component class (usually lazily: `instance: () => import('./clock').then((m) => m.Clock)`).
 * The component is created in the contributing module's injector, so it can inject that module's
 * providers and `MODULE_CONTEXT`.
 */
@Component({
  selector: 'mp-contribution-outlet',
  imports: [NgComponentOutlet],
  template: `
    @if (component(); as type) {
      <ng-container *ngComponentOutlet="type; injector: injector(); inputs: inputs()" />
    }
  `,
  host: { style: 'display: contents' },
})
export class ContributionOutlet {
  private readonly modules = inject(ModuleManager);

  /** The entry whose component to render. */
  readonly entry = input.required<ResolvedEntry>();
  /** Inputs passed to the rendered component. */
  readonly inputs = input<Record<string, unknown>>({});

  private readonly loaded = resource({
    params: () => this.entry(),
    loader: async ({ params }) => {
      const instance = params.hasInstance ? await params.instance() : null;
      return typeof instance === 'function' ? (instance as Type<unknown>) : null;
    },
  });

  protected readonly component = computed(() =>
    this.loaded.hasValue() ? this.loaded.value() : null,
  );

  protected readonly injector = computed(() => this.modules.injectorFor(this.entry()));
}
