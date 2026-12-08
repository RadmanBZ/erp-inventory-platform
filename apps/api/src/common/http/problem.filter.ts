import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '../../generated/prisma/client';

interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  code?: string;
  errors?: { path: string; message: string }[];
  requestId?: string;
}

/**
 * Every error leaves the API as RFC 9457 `application/problem+json`. Internal details
 * (stack traces, SQL) are logged with the request id and never sent to the client.
 */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { id?: string }>();
    const problem = this.toProblem(exception);
    problem.requestId = String(req.id ?? '');

    if (problem.status >= 500) {
      this.logger.error({ err: exception, requestId: req.id }, 'Unhandled error');
    }
    res.status(problem.status).type('application/problem+json').json(problem);
  }

  private toProblem(e: unknown): Problem {
    if (e instanceof HttpException) {
      const status = e.getStatus();
      const body = e.getResponse() as
        | string
        | { message?: string | string[]; code?: string; errors?: Problem['errors'] };
      const message =
        typeof body === 'string'
          ? body
          : Array.isArray(body.message)
            ? body.message.join(', ')
            : (body.message ?? e.message);
      return {
        type: 'about:blank',
        title: HttpStatus[status]?.replace(/_/g, ' ').toLowerCase() ?? 'error',
        status,
        detail: message,
        code: typeof body === 'object' ? body.code : undefined,
        errors: typeof body === 'object' ? body.errors : undefined,
      };
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') {
        const target = (e.meta?.target as string[] | undefined)?.join(', ') ?? 'value';
        return { type: 'about:blank', title: 'conflict', status: 409, code: 'DUPLICATE', detail: `A record with this ${target} already exists` };
      }
      if (e.code === 'P2025') {
        return { type: 'about:blank', title: 'not found', status: 404, code: 'NOT_FOUND', detail: 'Record not found' };
      }
      if (e.code === 'P2003') {
        return { type: 'about:blank', title: 'conflict', status: 409, code: 'IN_USE', detail: 'This record is referenced by other records' };
      }
    }
    return { type: 'about:blank', title: 'internal server error', status: 500, detail: 'Something went wrong' };
  }
}
