import { bootstrapMeridian } from '@meridian/shell';
import { studioOptions } from './app/studio';

bootstrapMeridian(studioOptions()).catch((error: unknown) => {
  console.error(error);
});
