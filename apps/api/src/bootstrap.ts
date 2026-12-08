import type { INestApplication } from '@nestjs/common';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { env } from './config/env';

/** Shared by main.ts and the e2e tests so both exercise the same HTTP stack. */
export function configureApp(app: INestApplication) {
  const http = app.getHttpAdapter().getInstance();
  http.disable('x-powered-by');
  if (env().TRUST_PROXY) http.set('trust proxy', 1);

  app.setGlobalPrefix('api/v1', { exclude: ['health/live', 'health/ready'] });
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-origin' },
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  // JSON APIs only. Never let a browser cache authenticated responses.
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.enableCors({ origin: [env().WEB_ORIGIN], credentials: true });
  app.enableShutdownHooks();
}
