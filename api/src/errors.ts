// Flat error shape per the CONTRACT (spec §5): { "error": "<CODE>", "message": "<text>" }.
export class AppError extends Error {
  constructor(public statusCode: number, public code: string, message: string) {
    super(message);
  }
}
export const notFound = (m = 'Not found') => new AppError(404, 'NOT_FOUND', m);
export const validation = (m = 'Invalid request') => new AppError(400, 'VALIDATION', m);
export const unauthorized = (m = 'Unauthorized') => new AppError(401, 'UNAUTHENTICATED', m);
export const conflict = (m = 'Conflict') => new AppError(409, 'CONFLICT', m);
export const classStarted = (statusCode = 422, m = 'Class has started') => new AppError(statusCode, 'CLASS_STARTED', m);
export const classFull = (m = 'Class is full') => new AppError(409, 'CLASS_FULL', m);
export const alreadyBooked = (m = 'Already booked') => new AppError(409, 'ALREADY_BOOKED', m);
export const alreadyCancelled = (m = 'Already cancelled') => new AppError(409, 'ALREADY_CANCELLED', m);
export const cancellationClosed = (m = 'Cancellation window closed') => new AppError(409, 'CANCELLATION_CLOSED', m);
export const spotAvailable = (m = 'A spot is available; book instead') => new AppError(409, 'SPOT_AVAILABLE', m);
export const alreadyWaitlisted = (m = 'Already on the waitlist') => new AppError(409, 'ALREADY_WAITLISTED', m);
export const unavailable = (m = 'Service unavailable') => new AppError(503, 'SERVICE_UNAVAILABLE', m);

/** Map any thrown value to { status, code, message }. */
export function mapError(err: any): { status: number; code: string; message: string } {
  if (err instanceof AppError) return { status: err.statusCode, code: err.code, message: err.message };
  const c = err?.code as string | undefined;
  if (c === '23505') return { status: 409, code: 'CONFLICT', message: 'Conflict' };
  if (c === '22021' || c === '22P02') return { status: 400, code: 'VALIDATION', message: 'Invalid request' };
  if (c === '40P01' || c === '55P03' || c === '57014' || c === 'POOL_TIMEOUT')
    return { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' };
  if (/timeout exceeded when trying to connect/i.test(String(err?.message))) return { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' };
  if (c === '57P01' || c === '57P02' || c === '57P03' || c === 'ECONNREFUSED' || c === 'ENOTFOUND' || c === 'ECONNRESET' || c === 'ETIMEDOUT' || c === 'EAI_AGAIN' || c === 'EHOSTUNREACH')
    return { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' };
  if (Array.isArray(err?.errors) && err.errors.some((x: any) => /^(ECONN|ENOTFOUND|ETIMEDOUT|EHOST)/.test(String(x?.code))))
    return { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' };
  if (/connection terminated|connection ended unexpectedly/i.test(String(err?.message))) return { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' };
  if (typeof c === 'string' && c.startsWith('08')) return { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' };
  if (c === 'FST_ERR_CTP_BODY_TOO_LARGE') return { status: 413, code: 'VALIDATION', message: 'Body too large' };
  if (c === 'FST_ERR_CTP_INVALID_MEDIA_TYPE') return { status: 415, code: 'VALIDATION', message: 'Unsupported media type' };
  if (err?.validation || c === 'FST_ERR_CTP_INVALID_CONTENT_LENGTH' || c === 'FST_ERR_CTP_EMPTY_JSON_BODY' || c === 'FST_ERR_CTP_INVALID_JSON_BODY' || c === 'FST_ERR_VALIDATION' || err?.statusCode === 400)
    return { status: 400, code: 'VALIDATION', message: 'Invalid request' };
  if (err?.statusCode === 404) return { status: 404, code: 'NOT_FOUND', message: 'Not found' };
  return { status: 500, code: 'INTERNAL', message: 'Internal error' };
}
