import { Component, effect, inject, linkedSignal } from '@angular/core';
import { GlobalContext, I18nService, msg } from '@meridian/core';
import { Node } from '@meridian/nodes';
import { ViewContext } from '@meridian/windows';
import { PropertySheet } from '../property-sheet/property-sheet';

/**
 * The standard Properties view: a property sheet of the nodes selected in the active view. While
 * the Properties view itself is active it keeps showing them, so they can be edited.
 */
@Component({
  selector: 'mp-properties-view',
  imports: [PropertySheet],
  template: `<mp-property-sheet [nodes]="nodes()" [label]="view.displayName()" />`,
  styles: ':host { display: block; block-size: 100%; }',
})
export class PropertiesView {
  protected readonly view = inject(ViewContext);
  private readonly globalContext = inject(GlobalContext);
  private readonly i18n = inject(I18nService);

  protected readonly nodes = linkedSignal<
    { readonly nodes: readonly Node[]; readonly self: boolean },
    readonly Node[]
  >({
    source: () => ({
      nodes: this.globalContext.lookup.lookupAll(Node),
      self: this.view.active(),
    }),
    computation: (source, previous) => (source.self && previous ? previous.value : source.nodes),
  });

  constructor() {
    effect(() => {
      const [node, ...rest] = this.nodes();
      this.view.tooltip.set(
        node && rest.length === 0
          ? this.i18n.format(msg('meridian.explorer.propertiesOf', { name: node.displayName() }))
          : this.view.displayName(),
      );
    });
  }
}
