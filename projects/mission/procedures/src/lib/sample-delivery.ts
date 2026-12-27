import { inject, Injectable } from '@angular/core';
import { PreferencesService, StartupTask } from '@meridian/core';
import { RESOURCE_PROVIDER } from '@meridian/resources';
import { PROCEDURES_FOLDER, SAMPLE_PROCEDURES } from './samples';

/** The samples from before the console kept a record of them. */
const BEFORE_THE_RECORD = ['Battery recovery', 'Contact check', 'Save power'].map(
  (name) => `${PROCEDURES_FOLDER}/${name}.procedure`,
);

/**
 * Brings sample procedures that are newer than the workspace into it, each of them once: a sample
 * that the operator deletes, renames or changes stays that way.
 */
@Injectable()
export class SampleDelivery implements StartupTask {
  private readonly storage = inject(RESOURCE_PROVIDER);
  private readonly preferences = inject(PreferencesService).forModule('mc.procedures');

  async run(): Promise<void> {
    await this.preferences.ready;
    const delivered = this.preferences.get<readonly string[]>('samples', BEFORE_THE_RECORD);
    const known = delivered();
    const added = Object.entries(SAMPLE_PROCEDURES).filter(([path]) => !known.includes(path));
    if (!added.length) return;
    if (!(await this.storage.stat(PROCEDURES_FOLDER))) {
      await this.storage.createFolder(PROCEDURES_FOLDER);
    }
    for (const [path, text] of added) {
      if (!(await this.storage.stat(path))) await this.storage.write(path, text);
    }
    delivered.set([...known, ...added.map(([path]) => path)]);
  }
}
