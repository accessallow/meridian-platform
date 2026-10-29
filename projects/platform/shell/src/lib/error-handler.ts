import { ErrorHandler, inject, Injectable, Injector } from '@angular/core';
import { LogService, StatusDisplayer } from '@meridian/core';
import { ERRORS_LOG_SOURCE } from '@meridian/notifications';

/**
 * The global error handler: the NetBeans exception reporter. Every uncaught error is logged under
 * `meridian.errors` and announced in the status bar. The notifications module turns these log
 * records into an "Unexpected exception" notification with the stack trace as details.
 */
@Injectable()
export class MeridianErrorHandler implements ErrorHandler {
  // Resolved lazily: the error handler is created very early, before the platform services.
  private readonly injector = inject(Injector);
  private handling = false;

  handleError(error: unknown): void {
    if (this.handling) {
      console.error(error);
      return;
    }
    this.handling = true;
    try {
      this.injector
        .get(LogService)
        .forSource(ERRORS_LOG_SOURCE)
        .error('Unexpected exception.', error);
      const message = error instanceof Error ? error.message : String(error);
      this.injector
        .get(StatusDisplayer)
        .setText(`Unexpected exception: ${message}`, { clearAfterMs: 10_000 });
    } catch (reportingError) {
      console.error(error, reportingError);
    } finally {
      this.handling = false;
    }
  }
}
