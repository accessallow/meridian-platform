/*
 * Public API surface of @meridian/output.
 */

export { outputModule } from './lib/output-module';
export {
  InputOutput,
  IOProvider,
  MAX_OUTPUT_LINES,
  OUTPUT_VIEW_ID,
  OutputWriter,
  type LinkHandler,
  type OutputLine,
  type OutputLink,
  type OutputSegment,
  type OutputStream,
} from './lib/io';
export { parseAnsi, PLAIN, type AnsiRun, type AnsiStyle } from './lib/ansi';
