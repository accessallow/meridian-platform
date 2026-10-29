import {
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  Renderer2,
  untracked,
} from '@angular/core';
import { WindowManager } from '../window-manager';

/**
 * Shows a view instance's component inside this element: `<div [mpViewSlot]="instanceId"></div>`.
 * The component is created on first use. It belongs to the window manager, not to the slot, so
 * it survives being moved: the slot only moves the component's element in and out.
 */
@Directive({ selector: '[mpViewSlot]', host: { class: 'mp-view-slot' } })
export class ViewSlot implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);
  private readonly windows = inject(WindowManager);
  private current: string | null = null;
  private shown: HTMLElement | null = null;
  private destroyed = false;

  /** The instance id to show. */
  readonly mpViewSlot = input.required<string>();
  /** Emits whether the view could be shown once it is ready. */
  readonly loaded = output<boolean>();

  constructor() {
    effect(() => {
      const instanceId = this.mpViewSlot();
      // Show the new component when one is created or destroyed (e.g. after a role switch).
      this.windows.components();
      untracked(() => {
        if (this.current !== instanceId) this.release();
        this.current = instanceId;
        void this.windows.componentFor(instanceId).then((component) => {
          if (this.destroyed || this.current !== instanceId) return;
          const element = component ? (component.location.nativeElement as HTMLElement) : null;
          if (element && element.parentNode !== this.host)
            this.renderer.appendChild(this.host, element);
          this.shown = element;
          this.loaded.emit(component !== null);
        });
      });
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.release();
  }

  /** Takes the shown component's element out, unless another slot has taken it already. */
  private release(): void {
    if (this.shown?.parentNode === this.host) this.renderer.removeChild(this.host, this.shown);
    this.shown = null;
  }
}
