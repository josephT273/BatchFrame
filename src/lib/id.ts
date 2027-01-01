let fallbackSequence = 0;

export function createId(cryptoProvider: Pick<Crypto, 'randomUUID'> | null = globalThis.crypto): string {
  if (typeof cryptoProvider?.randomUUID === 'function') {
    return cryptoProvider.randomUUID();
  }

  fallbackSequence++;
  return `${Date.now().toString(36)}-${fallbackSequence.toString(36)}-${Math.random().toString(36).slice(2)}`;
}
