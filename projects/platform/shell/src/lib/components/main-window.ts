import { Component, inject, viewChild } from '@angular/core';
import { KeybindingService } from '@meridian/actions';
import { ThemeStyles } from '@meridian/ui';
import { BRANDING } from '../branding';
import { ShellStartup } from '../startup';
import { Menubar } from './menubar';
import { QuickSearchBox } from './quick-search-box';
import { Splash } from './splash';
import { StatusBar } from './status-bar';
import { ToolbarArea } from './toolbar-area';

/**
 * The application's main window: the splash screen while starting, then the menu bar, toolbar
 * rows with Quick Search, the workspace and the status bar. Every keydown on the page goes to the
 * menu bar (mnemonics) and then to the key bindings.
 */
@Component({
  selector: 'mp-main-window',
  imports: [ThemeStyles, Splash, Menubar, ToolbarArea, QuickSearchBox, StatusBar],
  template: `
    <mp-theme-styles />
    @switch (startup.state()) {
      @case ('ready') {
        <header class="chrome">
          <mp-menubar />
          <div class="toolbar-row">
            <mp-toolbar-area />
            <mp-quick-search />
          </div>
        </header>
        <main class="workspace" aria-label="Workspace">
          <p class="empty">{{ applicationName }}</p>
        </main>
        <mp-status-bar />
      }
      @case ('failed') {
        <div class="failure" role="alert">
          <h1>{{ applicationName }} could not start</h1>
          <p>{{ startup.error() }}</p>
        </div>
      }
      @default {
        <mp-splash />
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100vh;
      overflow: hidden;
    }
    .chrome {
      background: var(--mp-color-chrome);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .toolbar-row {
      display: flex;
      align-items: center;
    }
    .workspace {
      flex: 1;
      display: grid;
      place-items: center;
      min-block-size: 0;
    }
    .empty {
      color: var(--mp-color-text-muted);
    }
    .failure {
      margin: auto;
      max-inline-size: 40em;
    }
  `,
  host: {
    class: 'mp-root',
    '(document:keydown)': 'onKeydown($event)',
  },
})
export class MainWindow {
  private readonly keys = inject(KeybindingService);
  private readonly menubar = viewChild(Menubar);
  protected readonly startup = inject(ShellStartup);
  protected readonly applicationName = inject(BRANDING).applicationName;

  protected onKeydown(event: KeyboardEvent): void {
    if (this.startup.state() !== 'ready') return;
    if (this.menubar()?.handleKey(event)) return;
    this.keys.handle(event);
  }
}
