import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { STATUS_CODES } from 'node:http';

// Every error leaves the API in one shape (RFC 9457 problem details).
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = randomUUID();
    const status = statusOf(exception);
    const body =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const details = typeof body === 'object' ? body : { message: body };
    const { message, errors } = details as {
      message?: string;
      errors?: unknown;
    };

    if (status >= 500) {
      this.logger.error(
        `${requestId} ${exception instanceof Error ? exception.stack : String(exception)}`,
      );
    }

    response
      .status(status)
      .type('application/problem+json')
      .send(
        JSON.stringify({
          title: STATUS_CODES[status],
          status,
          // Internal error text is never sent to the client.
          detail: status === 500 ? undefined : message,
          errors,
          requestId,
        }),
      );
  }
}

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();
  // Errors from the body parser (bad JSON, too large) carry their own status.
  const status = (exception as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500
    ? status
    : 500;
}
