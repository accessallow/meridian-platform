import { inject } from '@angular/core';
import { fuzzyMatch, QuickSearchItem, QuickSearchProvider } from '@meridian/actions';
import { DataObjects } from '@meridian/resources';
import { PROCEDURE_EXTENSION } from './procedure';
import { PROCEDURES_FOLDER } from './samples';

/** Quick Search over the procedures by name; opens the file. */
export class ProcedureSearch implements QuickSearchProvider {
  private readonly files = inject(DataObjects);

  async search(query: string): Promise<readonly QuickSearchItem[]> {
    const folder = query.trim() ? await this.files.findPath(PROCEDURES_FOLDER) : null;
    const resources = (await folder?.resource.children()) ?? [];
    return resources.flatMap((resource) => {
      if (resource.extension() !== PROCEDURE_EXTENSION) return [];
      const title = resource.name().slice(0, -PROCEDURE_EXTENSION.length - 1);
      const match = fuzzyMatch(query, title);
      if (!match) return [];
      return {
        id: resource.path(),
        title,
        detail: 'Procedure',
        icon: 'mc-procedure',
        score: match.score,
        ranges: match.ranges,
        run: async () => (await this.files.find(resource)).open(),
      };
    });
  }
}
