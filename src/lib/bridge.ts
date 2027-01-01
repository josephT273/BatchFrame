import { Capacitor } from '@capacitor/core';

/**
 * Thin runtime bridge.
 * Wails uses the Go backend, while Android and browsers use the TypeScript engine.
 */

export function isWailsRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { wails?: unknown }).wails);
}

export function isAndroidRuntime(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getRuntimeLabel(): string {
  if (isWailsRuntime()) return 'Wails 3 Desktop (Go Engine)';
  return isAndroidRuntime() ? 'Android App (Browser Engine)' : 'Browser Preview Engine';
}
