import { defineAction } from '@meridian/actions';
import { msg } from '@meridian/core';
import { Openable } from './capabilities';
import { OPEN_ACTION_ID } from './data-object';

/** Open: opens every selected Openable, for example files in the Files view. */
export const openAction = defineAction<Openable>({
  id: OPEN_ACTION_ID,
  category: 'File',
  displayName: msg('meridian.resources.open'),
  icon: 'file',
  context: { key: Openable, cardinality: 'many' },
  perform: async (openables) => {
    for (const openable of openables) await openable.open();
  },
});
