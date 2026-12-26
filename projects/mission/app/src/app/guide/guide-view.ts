import { DOCUMENT } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { ActionService } from '@meridian/actions';
import { OptionsService } from '@meridian/options';
import { Button, Icon } from '@meridian/ui';
import { WindowManager } from '@meridian/windows';
import { Stage, STAGES, Story } from './story';

interface Offer {
  readonly label: string;
  readonly icon: string;
  readonly primary?: boolean;
  run(): unknown;
}

const TITLES: Readonly<Record<Exclude<Stage, 'ready' | 'done'>, string>> = {
  watch: 'A quiet shift',
  notice: 'Something is wrong',
  investigate: 'Find out why',
  act: 'Repair it',
  recover: 'Back to normal',
  extend: 'Something new',
};
type Told = keyof typeof TITLES;
const TOLD = STAGES.filter((stage): stage is Told => stage in TITLES);

/** What the plugin adds, and where to get it. */
const APPROACHES = 'mc.debris.approaches';
const PLUGINS_ACTION = 'meridian.plugins.show';

/** The Guide: a story of three minutes through the console, or a way to start it. */
@Component({
  selector: 'mc-guide-view',
  imports: [Button, Icon],
  template: `
    @switch (story.stage()) {
      @case ('ready') {
        <h2>Your shift begins</h2>
        @if (story.over()) {
          <p>
            Kestrel 1 had a fault during this shift, and it is over. Begin a new shift to see the
            story from the start.
          </p>
        } @else {
          <p>
            You look after six satellites. They and their faults are invented; their orbits are
            computed for real.
          </p>
          <p>Something will go wrong on this shift. It takes about three minutes to put right.</p>
        }
      }
      @case ('done') {
        <h2>Well done</h2>
        <p>
          You found the fault and repaired it. The mission goes on, and every window is yours to
          arrange. What next?
        </p>
      }
      @default {
        <ol>
          @for (step of steps(); track step.stage) {
            <li [class]="step.state" [attr.aria-current]="step.state === 'now' ? 'step' : null">
              @if (step.state === 'past') {
                <mp-icon name="check" [size]="16" label="Done" />
              } @else {
                <span aria-hidden="true">{{ step.number }}</span>
              }
              {{ step.title }}
            </li>
          }
        </ol>
      }
    }
    <p class="text" role="status">{{ text() }}</p>
    <div class="offers">
      @for (offer of offers(); track offer.label) {
        <button
          mpButton
          type="button"
          [icon]="offer.icon"
          [variant]="offer.primary ? 'primary' : 'default'"
          (click)="offer.run()"
        >
          {{ offer.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      min-block-size: 100%;
      padding: var(--mp-space-3);
    }
    h2 {
      margin: 0 0 var(--mp-space-2);
      font-size: 1.1em;
      font-weight: 600;
    }
    p {
      margin: 0 0 var(--mp-space-3);
    }
    .text:empty {
      display: none;
    }
    ol {
      margin: 0 0 var(--mp-space-3);
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
      min-block-size: 1.8em;
      color: var(--mp-color-text-muted);
    }
    li.now {
      font-weight: 600;
      color: var(--mp-color-text);
    }
    li span,
    li mp-icon {
      display: inline-grid;
      flex: none;
      place-items: center;
      inline-size: 16px;
    }
    .offers {
      display: flex;
      flex-wrap: wrap;
      gap: var(--mp-space-2);
    }
  `,
})
export class GuideView {
  protected readonly story = inject(Story);
  private readonly actions = inject(ActionService);
  private readonly windows = inject(WindowManager);
  private readonly options = inject(OptionsService);
  private readonly document = inject(DOCUMENT);

  protected readonly steps = computed(() => {
    const at = STAGES.indexOf(this.story.stage());
    return TOLD.map((stage, i) => {
      const position = STAGES.indexOf(stage);
      const state = position < at ? 'past' : position === at ? 'now' : 'later';
      return { stage, state, number: i + 1, title: TITLES[stage] };
    });
  });

  /** What to do now. A status region reads it out when it changes. */
  protected readonly text = computed(() => {
    switch (this.story.stage()) {
      case 'watch':
        return 'The fleet turns on the globe, 60 times faster than real time. Keep an eye on the Telemetry of Kestrel 1.';
      case 'notice':
        return 'The battery of Kestrel 1 runs down too fast: an alarm. The clock is back in real time. Select the alarm, and every view turns to its satellite.';
      case 'investigate':
        return 'Look at the Charts. The battery heater went on and never off again, although the battery is warm. There is a procedure for that.';
      case 'act':
        return this.story.failed()
          ? 'The procedure ended early. The Command Log says why. Run it again.'
          : 'Run the procedure. It waits until a ground station sees the satellite, then asks you for a go.';
      case 'recover':
        return this.story.healthy()
          ? 'All values are good again. Acknowledge the alarms to close them.'
          : 'The heater is off. Time runs fast again while the battery charges in sunlight.';
      case 'extend':
        return 'You repaired it. One more thing: the console can learn something new while it runs. Install Debris Watch in the Plugin Manager. A menu, a view and new alarms appear, without a reload.';
      default:
        return '';
    }
  });

  protected readonly offers = computed((): readonly Offer[] => {
    const story = this.story;
    const leave: Offer = {
      label: 'Leave the Story',
      icon: 'close',
      run: () => {
        story.stop();
      },
    };
    const again: Offer = {
      label: 'Begin a New Shift',
      icon: 'refresh',
      run: () => this.document.defaultView?.location.reload(),
    };
    switch (story.stage()) {
      case 'ready':
        if (story.over()) return [{ ...again, primary: true }];
        return [
          {
            label: 'Start the Story',
            icon: 'mc-run',
            primary: true,
            run: () => {
              story.start();
            },
          },
          this.view('What Is Real Here', 'info', 'mc.welcome'),
        ];
      case 'watch':
        return [leave];
      case 'notice':
        return [
          {
            label: 'Show the Alarm',
            icon: 'bell',
            primary: true,
            run: () => {
              story.showAlarm();
            },
          },
          leave,
        ];
      case 'investigate':
        return [
          this.view('Show the Charts', 'mc-chart', 'mc.chartsView'),
          {
            label: 'Open the Procedure',
            icon: 'mc-procedure',
            primary: true,
            run: () => story.openProcedure(),
          },
          leave,
        ];
      case 'act':
        return [
          { label: 'Run It', icon: 'mc-run', primary: true, run: () => story.runProcedure() },
          leave,
        ];
      case 'recover':
        return story.healthy()
          ? [
              {
                label: 'Acknowledge the Alarms',
                icon: 'check',
                primary: true,
                run: () => this.actions.perform('mc.alarms.acknowledgeAll'),
              },
              leave,
            ]
          : [leave];
      case 'extend':
        return [
          { ...this.action('Open the Plugin Manager', 'plus', PLUGINS_ACTION), primary: true },
          {
            label: 'Skip This',
            icon: 'check',
            run: () => {
              story.finish();
            },
          },
        ];
      case 'done':
        return [
          ...(this.windows.views().has(APPROACHES)
            ? [this.view('Close Approaches', 'mc-approach', APPROACHES)]
            : []),
          this.windows.role() === 'planning'
            ? this.layout('Overview Layout', 'mc-globe', 'default')
            : this.layout('Planning Layout', 'mc-pass', 'planning'),
          this.action('Write a Procedure', 'mc-procedure', 'meridian.dialogs.new'),
          {
            label: 'Change the Theme',
            icon: 'properties',
            run: () => this.options.show('appearance'),
          },
          this.action('Search', 'search', 'meridian.shell.quickSearch'),
          again,
        ];
    }
  });

  private view(label: string, icon: string, id: string): Offer {
    return { label, icon, run: () => this.windows.open(id) };
  }

  private layout(label: string, icon: string, role: string): Offer {
    return { label, icon, run: () => this.windows.setRole(role) };
  }

  private action(label: string, icon: string, id: string): Offer {
    return { label, icon, run: () => this.actions.perform(id) };
  }
}
