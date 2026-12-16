/**
 * Converts Prisma results into values supported by the
 * Server Component -> Client Component boundary.
 *
 * Prisma Decimal values become strings, preserving their exact decimal
 * representation. Dates become ISO strings. This helper is for transport
 * only; it must not be used in server-side financial calculations.
 */
export function serializeForClient<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
