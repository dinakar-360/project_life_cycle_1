import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

/** An error with an HTTP status and a message safe to show the user. */
export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const notFound = (what = 'That item') => new HttpError(404, 'not_found', `${what} doesn’t exist.`);
export const forbidden = (message = 'You don’t have access to this.') => new HttpError(403, 'forbidden', message);
export const conflict = (message: string) => new HttpError(409, 'conflict', message);
export const STALE = 'Someone else changed this job just now. Refresh to see the latest.';

/** Validate input with a shared Zod schema; 400 with field messages if it fails. */
export function parse<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const r = schema.safeParse(value ?? {});
  if (r.success) return r.data;
  const details = r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  throw new HttpError(400, 'invalid_input', details[0]?.message ?? 'Check the form and try again.', details);
}

export function errorHandler(err: FastifyError | HttpError, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof HttpError) {
    return reply.status(err.status).send({ error: err.code, message: err.message, details: err.details });
  }
  const status = (err as FastifyError).statusCode ?? 500;
  if (status === 429) return reply.status(429).send({ error: 'rate_limited', message: 'Too many tries. Wait a minute and try again.' });
  if (status < 500) return reply.status(status).send({ error: 'bad_request', message: 'That request wasn’t understood.' });
  req.log.error({ err }, 'unhandled error');
  return reply.status(500).send({ error: 'server_error', message: 'Something went wrong on the server. Try again; if it keeps happening, tell the Super Admin.' });
}
