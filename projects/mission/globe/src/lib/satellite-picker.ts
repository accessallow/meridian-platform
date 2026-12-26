import { Component, inject } from '@angular/core';
import { MissionScene } from './mission-scene';

/** Chooses the satellite in focus, in the toolbar of the globe and of the map. */
@Component({
  selector: 'mc-satellite-picker',
  template: `
    <label>
      Satellite
      <select (change)="choose($event)">
        @if (!scene.focused()) {
          <option value="" selected>None</option>
        }
        @for (satellite of scene.satellites(); track satellite.id) {
          <option [value]="satellite.id" [selected]="satellite.id === scene.focused()?.id">
            {{ satellite.name }}
          </option>
        }
      </select>
    </label>
  `,
  styles: `
    label {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
    }
    select {
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: var(--mp-color-text);
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
  `,
})
export class SatellitePicker {
  protected readonly scene = inject(MissionScene);

  protected choose(event: Event): void {
    this.scene.selectId((event.target as HTMLSelectElement).value);
  }
}
