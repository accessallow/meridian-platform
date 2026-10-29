import { computed, inject, Injectable, runInInjectionContext, Signal } from '@angular/core';
import {
  ContributionRegistry,
  LayerDefinition,
  LayerEntry,
  MessageRef,
  ModuleManager,
  msg,
  registryPath,
  ResolvedEntry,
} from '@meridian/core';
import { DialogDisplayer } from './dialog-displayer';
import { TemplateCategory, TemplateChooser, TemplateSource } from './template-chooser';
import { WizardDescriptor } from './wizard';

/** Creates a wizard. It runs in the contributing module's injection context, so it may `inject()`. */
export type WizardFactory = () => WizardDescriptor | Promise<WizardDescriptor>;

/** A wizard registered in the `Wizards` folder. */
export interface WizardRegistration {
  readonly id: string;
  readonly displayName: MessageRef;
  readonly description?: MessageRef;
  readonly icon?: string;
  readonly position?: number;
  /** Lazily loads the factory: `() => import('./new-customer').then((m) => m.newCustomerWizard)`. */
  readonly wizard: () => WizardFactory | Promise<WizardFactory>;
}

/** A template of the New… wizard, registered in `Templates/<category>`. */
export interface TemplateRegistration extends WizardRegistration {
  /** The id of a category registered with {@link templateCategory}. */
  readonly category: string;
}

/** The folder of registered wizards. */
export const WIZARDS_FOLDER = 'Wizards';
/** The folder of New… template categories; each category is a subfolder of templates. */
export const TEMPLATES_FOLDER = 'Templates';

function entryOf(registration: WizardRegistration): LayerEntry {
  return {
    id: registration.id,
    ...(registration.position !== undefined ? { position: registration.position } : {}),
    attrs: {
      displayName: registration.displayName,
      ...(registration.description !== undefined ? { description: registration.description } : {}),
      ...(registration.icon !== undefined ? { icon: registration.icon } : {}),
    },
    instance: registration.wizard,
  };
}

/** Registers wizards in the `Wizards` folder. Run one with `WizardService.run(id)`. */
export function registerWizards(...registrations: readonly WizardRegistration[]): LayerDefinition {
  return { [WIZARDS_FOLDER]: registrations.map(entryOf) };
}

/** Registers templates for the New… wizard. */
export function registerTemplates(
  ...registrations: readonly TemplateRegistration[]
): LayerDefinition {
  const layer: Record<string, LayerEntry[]> = {};
  for (const registration of registrations) {
    (layer[registryPath(TEMPLATES_FOLDER, registration.category)] ??= []).push(
      entryOf(registration),
    );
  }
  return layer;
}

/** Names and orders a category of templates. */
export function templateCategory(
  id: string,
  displayName: MessageRef,
  position?: number,
): LayerDefinition {
  return {
    [TEMPLATES_FOLDER]: [
      { id, attrs: { displayName }, ...(position !== undefined ? { position } : {}) },
    ],
  };
}

/**
 * Runs registered wizards and the New… wizard (`File › New…`), which lists the `Templates`
 * folder by category and then continues with the chosen template's own panels, like the
 * NetBeans New File wizard.
 */
@Injectable({ providedIn: 'root' })
export class WizardService implements TemplateSource {
  private readonly registry = inject(ContributionRegistry);
  private readonly modules = inject(ModuleManager);
  private readonly displayer = inject(DialogDisplayer);

  /** The template categories that contain templates, in order. */
  readonly categories: Signal<readonly TemplateCategory[]> = computed(() => {
    const folder = this.registry.folder(TEMPLATES_FOLDER);
    const named = new Map(folder.entries().map((e) => [e.id, e]));
    return folder
      .subfolders()
      .map((id) => ({
        id,
        displayName: (named.get(id)?.attrs['displayName'] as MessageRef | undefined) ?? id,
        templates: this.registry.folder(registryPath(TEMPLATES_FOLDER, id)).entries(),
      }))
      .filter((c) => c.templates.length > 0);
  });

  /** Creates the wizard of a `Wizards` or `Templates` entry, in its module's injection context. */
  async create(entry: ResolvedEntry): Promise<WizardDescriptor> {
    const factory = (await entry.instance()) as WizardFactory;
    return runInInjectionContext(this.modules.injectorFor(entry), factory);
  }

  /**
   * Runs the wizard registered as `id` in the `Wizards` folder. Resolves with its result, or
   * `null` if the user cancelled.
   */
  async run(id: string): Promise<unknown> {
    const entry = this.registry.entry(registryPath(WIZARDS_FOLDER, id));
    if (!entry) throw new Error(`No wizard "${id}" is registered.`);
    return this.displayer.runWizard(await this.create(entry));
  }

  /** Runs the New… wizard, starting in `category` if given. */
  newFromTemplate(category?: string): Promise<unknown> {
    return this.displayer.runWizard(this.newWizard(category));
  }

  /** Builds the New… wizard: Choose Template, then the chosen template's panels. */
  newWizard(category?: string): WizardDescriptor {
    const chooser = new TemplateChooser(this, category);
    const choose = {
      id: 'meridian.dialogs.chooseTemplate',
      title: msg('meridian.dialogs.chooseTemplate'),
      component: () => import('./choose-template-panel').then((m) => m.ChooseTemplatePanel),
      inputs: { chooser },
      validate: () => chooser.problem(),
    };
    return new WizardDescriptor({
      title: msg('meridian.dialogs.newTitle'),
      panels: () => {
        const inner = chooser.wizard();
        return inner ? [choose, inner] : [choose];
      },
      finish: (progress) => {
        const inner = chooser.wizard();
        if (!inner) throw new Error('No template is selected.');
        return inner.finish(progress);
      },
    });
  }
}
