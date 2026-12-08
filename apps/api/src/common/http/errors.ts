import { HttpException, HttpStatus } from '@nestjs/common';

/** Domain errors carry a stable machine code the UI can branch on. */
export class DomainError extends HttpException {
  constructor(
    status: HttpStatus,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}

export const notFound = (entity: string) =>
  new DomainError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${entity} not found`);
export const conflict = (code: string, message: string, details?: unknown) =>
  new DomainError(HttpStatus.CONFLICT, code, message, details);
export const badRequest = (code: string, message: string, details?: unknown) =>
  new DomainError(HttpStatus.UNPROCESSABLE_ENTITY, code, message, details);
export const forbidden = (message = 'You do not have permission to do that') =>
  new DomainError(HttpStatus.FORBIDDEN, 'FORBIDDEN', message);
export const unauthorized = (code = 'UNAUTHENTICATED', message = 'Sign in to continue') =>
  new DomainError(HttpStatus.UNAUTHORIZED, code, message);
