/**
 * Returns a shallow copy of `obj` with all `undefined` properties removed.
 * Useful when forwarding partial DTOs without leaving explicit `undefined` keys.
 */
export function stripUndefined<T extends Record<string, unknown>>(
  obj: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}
