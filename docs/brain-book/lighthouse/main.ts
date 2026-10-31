import { indexedDbStorage } from '@meridian/core';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { optionsModule } from '@meridian/options';
import { bootstrapMeridian } from '@meridian/shell';
import { LIGHTHOUSE } from './branding';
import { deskModule } from './desk-module';
import { deskDataModule } from './memory-store';
import { deskModelModule } from './model';

void bootstrapMeridian({
  branding: LIGHTHOUSE,
  storage: indexedDbStorage('lighthouse'),
  modules: [
    nodesModule,
    explorerModule,
    optionsModule,
    deskModelModule,
    deskDataModule,
    deskModule,
  ],
});
