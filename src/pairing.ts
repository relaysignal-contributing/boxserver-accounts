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
