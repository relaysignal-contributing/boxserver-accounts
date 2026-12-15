export function parsePairing(fragment: string, hasOpener: boolean) {
  const params = new URLSearchParams(fragment.replace(/^#/, ''));
  const nonce = params.get('pair');
  const returnOrigin = params.get('returnOrigin');
  if (!hasOpener || !nonce || !/^[0-9a-f]{64}$/.test(nonce) || !returnOrigin) return null;
  if (returnOrigin !== 'null') {
    try {
      const url = new URL(returnOrigin);
      if (!['https:','http:'].includes(url.protocol) || url.origin !== returnOrigin) return null;
    } catch {return null;}
  }
  return {nonce, returnOrigin};
}

// Keep this popup's pairing through reloads, without sending it to Render.
export function restorePairing(fragment: string, hasOpener: boolean,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, now = Date.now()) {
  const key = 'boxserver.pairing.v1';
  const incoming = parsePairing(fragment, hasOpener);
  try {
    if (incoming) {
      storage?.setItem(key, JSON.stringify({fragment, expiresAt: now + 20 * 60 * 1000}));
      return incoming;
    }
    if (!hasOpener || fragment) {storage?.removeItem(key); return null;}
    const saved = JSON.parse(storage?.getItem(key) || 'null');
    if (saved?.expiresAt > now && saved.expiresAt <= now + 20 * 60 * 1000 && typeof saved.fragment === 'string') {
      return parsePairing(saved.fragment, hasOpener);
    }
    storage?.removeItem(key);
  } catch {return incoming;}
  return null;
}
