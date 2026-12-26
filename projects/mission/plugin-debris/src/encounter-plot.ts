import { Component, computed, input } from '@angular/core';
import { Condition } from '@mc/model';
import { Approach, riskOf, SCREENED } from './approach';

/** Kilometres from the satellite: where alarms and warnings begin, and the edge. */
const RINGS = [1, 5, SCREENED] as const;
const RADIUS = 100;

/** The square root gives the dangerous distances more room than their share. */
const scale = (distance: number) => Math.sqrt(distance / SCREENED) * RADIUS;

interface Mark {
  readonly id: string;
  readonly risk: Condition;
  readonly selected: boolean;
  readonly place: string;
}

/**
 * The view along an object's path at its closest, with the satellite in the middle: how far each
 * object passes, and whether above or below. The table beside it says the same in words.
 */
@Component({
  selector: 'mc-encounter-plot',
  template: `
    <svg viewBox="-112 -112 224 224" role="img" [attr.aria-label]="summary()">
      @for (ring of rings; track ring.distance) {
        <circle class="ring" [class]="ring.name" [attr.r]="ring.radius" />
        <text class="scale" x="3" [attr.y]="ring.radius - 3">{{ ring.distance }} km</text>
      }
      <path class="axis" d="M-100 0H100M0-100V100" />
      <text class="scale" x="3" y="-102">Above</text>
      <rect class="satellite" x="-3" y="-3" width="6" height="6" />
      @for (mark of marks(); track mark.id) {
        <g [attr.transform]="mark.place" [class]="mark.risk">
          @if (mark.selected) {
            <circle class="selected" r="9" />
          }
          @switch (mark.risk) {
            @case ('alarm') {
              <path d="M-2-5H2L5-2V2L2 5H-2L-5 2V-2Z" />
            }
            @case ('warning') {
              <path d="M0-5L5 4H-5Z" />
            }
            @default {
              <circle r="3.5" />
            }
          }
        </g>
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    svg {
      display: block;
      block-size: 100%;
      inline-size: 100%;
    }
    .ring,
    .axis {
      fill: none;
      stroke: var(--mp-color-border);
    }
    .ring.alarm {
      stroke: var(--mp-color-danger);
      stroke-dasharray: 3 2;
    }
    .ring.warning {
      stroke: var(--mp-color-warning);
      stroke-dasharray: 3 2;
    }
    .scale {
      font-size: 9px;
      fill: var(--mp-color-text-muted);
    }
    .satellite {
      fill: var(--mp-color-text);
    }
    g {
      fill: var(--mp-color-text-muted);
      stroke: var(--mp-color-background);
      stroke-width: 1;
    }
    g.alarm {
      fill: var(--mp-color-danger);
    }
    g.warning {
      fill: var(--mp-color-warning);
    }
    .selected {
      fill: none;
      stroke: var(--mp-color-accent);
      stroke-width: 2;
    }
  `,
})
export class EncounterPlot {
  readonly approaches = input.required<readonly Approach[]>();
  readonly selected = input<string | null>(null);

  protected readonly rings = RINGS.map((distance, i) => ({
    distance,
    radius: scale(distance),
    name: ['alarm', 'warning', 'edge'][i] ?? 'edge',
  }));

  protected readonly marks = computed(() => {
    const selected = this.selected();
    return (
      this.approaches()
        .map((approach): Mark => {
          const { id, distance, above, object } = approach;
          const beside = Math.sqrt(Math.max(0, distance ** 2 - above ** 2));
          // Which side it passes depends on where one looks from; half of them go to each.
          const side = Number(object.id) % 2 ? 1 : -1;
          const zoom = distance > 0 ? scale(distance) / distance : 0;
          const x = (beside * side * zoom).toFixed(1);
          const y = (-above * zoom).toFixed(1);
          return {
            id,
            risk: riskOf(approach),
            selected: id === selected,
            place: `translate(${x} ${y})`,
          };
        })
        // The selected one is painted last, on top.
        .sort((a, b) => Number(a.selected) - Number(b.selected))
    );
  });

  protected readonly summary = computed(() => {
    const count = (limit: number) => this.approaches().filter((a) => a.distance < limit).length;
    return `Approaches around the satellite: ${String(count(1))} within 1 km, ${String(count(5))} within 5 km, ${String(this.approaches().length)} within 25 km`;
  });
}
