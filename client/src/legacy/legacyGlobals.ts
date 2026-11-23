/*
 * Typed access to functions the legacy runtime (public/legacy/app.js) defines as globals.
 * React calls into the scene/camera/modals through here; each call is a no-op until the runtime has loaded.
 */
type LegacyFn = (...args: any[]) => any;

const globals = window as unknown as Record<string, unknown>;

export function callLegacy(name: string, ...args: unknown[]): unknown {
  const fn = globals[name];
  if (typeof fn === 'function') return (fn as LegacyFn)(...args);
  return undefined;
}

export function getLegacy<T = unknown>(name: string): T | undefined {
  return globals[name] as T | undefined;
}
