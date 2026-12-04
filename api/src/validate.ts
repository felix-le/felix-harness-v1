import { validation } from './errors.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** Query params arrive as strings (coerceTypes: false), so pagination is parsed by hand. */
export function parsePagination(query: Record<string, unknown>): { page: number; limit: number } {
  let page = 1;
  let limit = 20;
  const rawPage = query.page;
  if (rawPage !== undefined) {
    if (typeof rawPage !== 'string' || !/^\d+$/.test(rawPage)) throw validation('Invalid page');
    page = Number(rawPage);
    if (!Number.isSafeInteger(page) || page < 1) throw validation('Invalid page');
  }
  const rawLimit = query.limit;
  if (rawLimit !== undefined) {
    if (typeof rawLimit !== 'string' || !/^\d+$/.test(rawLimit)) throw validation('Invalid limit');
    limit = Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit < 1) throw validation('Invalid limit');
    if (limit > 100) limit = 100; // clamp (D5/D-15): spec "max 100" is a cap
  }
  return { page, limit };
}

/** ?date=YYYY-MM-DD, UTC date of starts_at (D6). Returns null when absent. */
export function parseDateFilter(query: Record<string, unknown>): string | null {
  const raw = query.date;
  if (raw === undefined) return null;
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw validation('Invalid date');
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) throw validation('Invalid date');
  return raw;
}
