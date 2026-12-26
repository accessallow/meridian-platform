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
        [marks]="marks"
        tabindex="0"
        role="application"
        aria-label="Globe. Arrow keys turn it, plus and minus zoom. The Fleet view lists the positions."
        [hidden]="failed()"
        (unavailable)="failed.set(true)"
      ></canvas>
      <canvas #marks class="marks" aria-hidden="true" [hidden]="failed()"></canvas>
      @if (!failed()) {
        <ul class="legend">
          <li><span class="area-key"></span>Can see the satellite</li>
          <li><span class="contact-key"></span>In contact</li>
        </ul>
      }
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
      background: linear-gradient(var(--mp-color-surface), var(--mp-color-background));
    }
    .marks,
    .legend {
      pointer-events: none;
    }
    .legend {
      position: absolute;
      inset-block-end: var(--mp-space-2);
      inset-inline-end: var(--mp-space-3);
      display: flex;
      gap: var(--mp-space-4);
      margin: 0;
      padding: 1px var(--mp-space-2);
      background: color-mix(in srgb, var(--mp-color-background) 80%, transparent);
      border-radius: var(--mp-radius);
      font-size: var(--mp-font-size-small);
      color: var(--mp-color-text-muted);
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
    }
    .area-key {
      inline-size: 12px;
      block-size: 12px;
      border: 1.5px dashed var(--mp-color-accent);
      border-radius: 50%;
    }
    .contact-key {
      inline-size: 16px;
      border-block-end: 2px solid var(--mp-color-flow-telemetry);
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
