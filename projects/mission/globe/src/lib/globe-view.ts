import { Component, inject, signal } from '@angular/core';
import { IconButton } from '@meridian/ui';
import { GlobeCanvas } from './globe-canvas';
import { GlobeRequests, MissionScene } from './mission-scene';
import { SatellitePicker } from './satellite-picker';

/**
 * The Globe: the Earth with day and night, the ground stations, and every satellite on its
 * orbit. Drag or use the arrow keys to turn it; click a satellite to work with it.
 */
@Component({
  selector: 'mc-globe-view',
  imports: [GlobeCanvas, IconButton, SatellitePicker],
  providers: [MissionScene],
  template: `
    <div class="bar">
      <mc-satellite-picker />
      @if (!failed()) {
        <span class="tools">
          <button
            mpIconButton
            type="button"
            icon="mc-centre"
            label="Centre on the satellite"
            (click)="requests.requestCentre()"
          ></button>
          <button
            mpIconButton
            type="button"
            icon="mc-zoom-in"
            label="Zoom in"
            (click)="globe.zoomIn()"
          ></button>
          <button
            mpIconButton
            type="button"
            icon="mc-zoom-out"
            label="Zoom out"
            (click)="globe.zoomOut()"
          ></button>
        </span>
      }
    </div>
    <div class="area">
      <canvas
        mcGlobe
        #globe="mcGlobe"
        tabindex="0"
        role="application"
        aria-label="Globe. Arrow keys turn it, plus and minus zoom. The Fleet view lists the positions."
        [hidden]="failed()"
        (unavailable)="failed.set(true)"
      ></canvas>
      @if (failed()) {
        <p>
          The globe needs WebGL, which this browser does not offer. The Ground Track (Window menu)
          shows the same satellites on a flat map.
        </p>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: var(--mp-space-4);
      padding: var(--mp-space-2) var(--mp-space-3);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .tools {
      display: flex;
    }
    .area {
      position: relative;
      flex: 1;
      min-block-size: 0;
      overflow: hidden;
    }
    canvas {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      cursor: grab;
      touch-action: none;
    }
    canvas:active {
      cursor: grabbing;
    }
    canvas:focus-visible {
      outline: 2px solid var(--mp-color-focus);
      outline-offset: -2px;
    }
    canvas[hidden] {
      display: none;
    }
    p {
      max-inline-size: 36em;
      padding: var(--mp-space-5);
    }
  `,
})
export class GlobeView {
  protected readonly requests = inject(GlobeRequests);
  protected readonly failed = signal(false);
}
