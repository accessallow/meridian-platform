import { Component, inject } from '@angular/core';
import { ActionService, KeybindingService } from '@meridian/actions';
import { Button } from '@meridian/ui';

/** The Welcome document: what Mission Control is, what is simulated, and where to start. */
@Component({
  selector: 'mc-welcome-view',
  imports: [Button],
  template: `
    <article>
      <h1>Meridian Mission Control</h1>
      <p>
        An operations console for a small fleet of Earth-observation satellites, built on Meridian
        Platform. Every window can be moved, split, minimised, floated or maximised, and the layout
        is remembered.
      </p>
      <h2>What is real here</h2>
      <p>
        The fleet, its operator, its telemetry and its faults are invented. No real spacecraft is
        shown or controlled. Everything runs in this browser, and nothing you do leaves it.
      </p>
      <h2>Find your way</h2>
      <ul>
        @for (shortcut of shortcuts; track shortcut.action) {
          <li>
            <button mpButton [icon]="shortcut.icon" (click)="run(shortcut.action)">
              {{ shortcut.label }}
            </button>
            <span class="keys">{{ keys.shortcutFor(shortcut.action) ?? '' }}</span>
          </li>
        }
      </ul>
    </article>
  `,
  styles: `
    article {
      max-inline-size: 42em;
      padding: var(--mp-space-5);
    }
    h1 {
      margin-block-start: 0;
      font-size: 1.4em;
      font-weight: 600;
    }
    h2 {
      font-size: 1.1em;
      font-weight: 600;
    }
    ul {
      display: grid;
      gap: var(--mp-space-2);
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: var(--mp-space-3);
    }
    .keys {
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
    }
  `,
})
export class WelcomeView {
  protected readonly keys = inject(KeybindingService);
  private readonly actions = inject(ActionService);

  protected readonly shortcuts = [
    { action: 'meridian.shell.quickSearch', label: 'Search for anything', icon: 'search' },
    { action: 'meridian.shell.commandPalette', label: 'Run a command', icon: 'keyboard' },
    { action: 'meridian.shell.keyboardShortcuts', label: 'Keyboard shortcuts', icon: 'keyboard' },
  ] as const;

  protected run(action: string): void {
    void this.actions.perform(action);
  }
}
