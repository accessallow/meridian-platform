import { Component, inject } from '@angular/core';
import { ActionService, KeybindingService } from '@meridian/actions';
import { Button } from '@meridian/ui';
import { ViewContext } from '@meridian/windows';

interface Shortcut {
  readonly action: string;
  readonly label: string;
  readonly icon: string;
}

/** The Welcome document: what CRM Studio is, and where to start. */
@Component({
  selector: 'crm-welcome-view',
  imports: [Button],
  template: `
    <article class="welcome">
      <h1>{{ context.displayName() }} to Meridian CRM Studio</h1>
      <p>
        A desktop-class CRM workbench built on Meridian Platform. Every window can be moved, split,
        minimised, floated or maximised, and the layout is remembered.
      </p>
      <ul class="shortcuts">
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
    .welcome {
      max-inline-size: 42em;
      padding: var(--mp-space-5);
    }
    h1 {
      margin-block-start: 0;
      font-size: 1.4em;
      font-weight: 600;
    }
    .shortcuts {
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
  protected readonly context = inject(ViewContext);
  protected readonly keys = inject(KeybindingService);
  private readonly actions = inject(ActionService);

  protected readonly shortcuts: readonly Shortcut[] = [
    { action: 'meridian.shell.quickSearch', label: 'Search for anything', icon: 'search' },
    { action: 'meridian.shell.commandPalette', label: 'Run a command', icon: 'keyboard' },
    { action: 'meridian.shell.keyboardShortcuts', label: 'Keyboard shortcuts', icon: 'keyboard' },
  ];

  protected run(action: string): void {
    void this.actions.perform(action);
  }
}
