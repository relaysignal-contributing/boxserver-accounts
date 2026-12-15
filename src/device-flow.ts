// Microsoft public-client device authorization. Never accepts an account password.
import {MICROSOFT_CLIENT_ID} from './oauth-config';
export async function createDeviceFlow(request: typeof fetch, options: {
  clientId?: string; now?: () => number; sleep?: (ms: number) => Promise<void>;
  requestTimeoutMs?: number; onRetry?: () => void;
  onProgress?: (message: string) => void;
} = {}) {
  const clientId = options.clientId || MICROSOFT_CLIENT_ID;
  const now = options.now || Date.now;
  const sleep = options.sleep || ((ms: number) => new Promise<void>(r => setTimeout(r, ms)));
  const endpoint = "https://login.microsoftonline.com/consumers/oauth2/v2.0/";
  class ConnectionError extends Error {}
  const post = async (path: string, body: Record<string, string>) => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        (async () => {
          const response = await request(endpoint + path, {
            method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded"},
            body: new URLSearchParams(body).toString(), signal: controller.signal,
          });
          if (response.status === 429 || response.status >= 500) throw new ConnectionError();
          return await response.json();
        })(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new ConnectionError()); controller.abort();
          }, options.requestTimeoutMs ?? (path === 'devicecode' ? 75000 : 20000));
        }),
      ]);
    } catch {throw new ConnectionError('Could not reach Microsoft. Please start sign-in again.');}
    finally {clearTimeout(timer);}
  };
  const data = await post("devicecode", {client_id: clientId, scope: "XboxLive.signin offline_access"});
  if (!data.device_code || !data.user_code || !data.verification_uri || !Number.isFinite(data.expires_in)) {
    throw new Error("Microsoft could not start sign-in. Please try again.");
  }
  const verification = new URL(data.verification_uri);
  if (verification.protocol !== "https:" || !["microsoft.com", "www.microsoft.com", "login.microsoftonline.com"].includes(verification.hostname)) {
    throw new Error("Microsoft returned an unexpected sign-in address.");
  }
  const expiresAt = now() + data.expires_in * 1000;
  let interval = Math.max(5, Number(data.interval) || 5) * 1000;
  let cancelled = false;
  let wake: (() => void) | undefined;
  let checking = false;
  let lastCheckAt = now();
  const checkNow = () => {if (!checking) wake?.();};
  const cancel = () => { cancelled = true; wake?.(); };
  const token = (async () => {
    let failures = 0;
    while (!cancelled && now() < expiresAt) {
      const wait = Math.max(0, interval - (now() - lastCheckAt));
      // A manual check or returning to this page can wake a throttled browser
      // timer, while still honoring Microsoft's minimum polling interval.
      await Promise.race([sleep(wait), new Promise<void>(resolve => {wake = resolve;})]);
      wake = undefined;
      if (cancelled || now() >= expiresAt) break;
      if (now() - lastCheckAt < interval) continue;
      checking = true;
      lastCheckAt = now();
      options.onProgress?.('Checking Microsoft’s confirmation…');
      let result;
      try {
        result = await post("token", {
          client_id: clientId, grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: data.device_code,
        });
        failures = 0;
      } catch {
        if (cancelled) break;
        options.onRetry?.();
        failures++;
        if (failures >= 3) throw new Error('The connection to Microsoft stopped responding. Start a new sign-in request.');
        options.onProgress?.('Reconnecting to Microsoft. Keep this page open…');
        continue;
      } finally {checking = false;}
      if (cancelled) break;
      if (result.access_token) return result.access_token as string;
      if (result.error === "authorization_pending") {
        options.onProgress?.('Microsoft has not confirmed this code yet. If you finished signing in, check that you used the code shown on this page.');
        continue;
      }
      if (result.error === "slow_down") { interval += 5000; continue; }
      if (["authorization_declined", "access_denied"].includes(result.error)) throw new Error("Microsoft sign-in was cancelled.");
      if (result.error === "expired_token") break;
      throw new Error("Microsoft sign-in failed. Start a new sign-in request.");
    }
    throw new Error(cancelled ? "Microsoft sign-in was cancelled." : "The Microsoft sign-in code expired. Please try again.");
  })();
  // A UI may display the device code before it starts awaiting the token.
  void token.catch(() => {});
  return {url: verification.href, code: String(data.user_code), expiresAt, token, cancel, checkNow};
}
