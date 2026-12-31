/**
 * Thin runtime bridge.
 * When executed inside the Wails 3 desktop shell, bindings from ./bindings/*
 * talk directly to the Go backend services. In the standalone browser runtime,
 * the equivalent TypeScript composition engine handles processing and export.
 */

export function isWailsRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { wails?: unknown }).wails);
}

export function getRuntimeLabel(): string {
  return isWailsRuntime() ? 'Wails 3 Desktop (Go Engine)' : 'Browser Preview Engine';
}
