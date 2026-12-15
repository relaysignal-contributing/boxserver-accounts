// Microsoft public-client device authorization. Never accepts an account password.
export async function createDeviceFlow(request: typeof fetch, options: {
  clientId?: string; now?: () => number; sleep?: (ms: number) => Promise<void>;
} = {}) {
  const clientId = options.clientId || "c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb";
  const now = options.now || Date.now;
  const sleep = options.sleep || ((ms: number) => new Promise<void>(r => setTimeout(r, ms)));
  const endpoint = "https://login.microsoftonline.com/consumers/oauth2/v2.0/";
  const post = async (path: string, body: Record<string, string>) => {
    const response = await request(endpoint + path, {
      method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded"},
      body: new URLSearchParams(body).toString(),
    });
    return response.json();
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
  const cancel = () => { cancelled = true; };
  const token = (async () => {
    while (!cancelled && now() < expiresAt) {
      await sleep(interval);
      if (cancelled || now() >= expiresAt) break;
      const result = await post("token", {
        client_id: clientId, grant_type: "urn:ietf:params:oauth:grant-type:device_code", device_code: data.device_code,
      });
      if (cancelled) break;
      if (result.access_token) return result.access_token as string;
      if (result.error === "authorization_pending") continue;
      if (result.error === "slow_down") { interval += 5000; continue; }
      if (["authorization_declined", "access_denied"].includes(result.error)) throw new Error("Microsoft sign-in was cancelled.");
      if (result.error === "expired_token") break;
      throw new Error("Microsoft sign-in failed. Start a new sign-in request.");
    }
    throw new Error(cancelled ? "Microsoft sign-in was cancelled." : "The Microsoft sign-in code expired. Please try again.");
  })();
  // A UI may display the device code before it starts awaiting the token.
  void token.catch(() => {});
  return {url: verification.href, code: String(data.user_code), expiresAt, token, cancel};
}
