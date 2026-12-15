import initEpoxy, {EpoxyClient, EpoxyClientOptions} from '@mercuryworkshop/epoxy-tls';
let ready: Promise<EpoxyClient> | undefined;
let initialized: ReturnType<typeof initEpoxy> | undefined;
export function initTransport() {
  return ready ||= (async () => {
    await (initialized ||= initEpoxy());
    const options = new EpoxyClientOptions();
    options.wisp_v2 = false;
    options.udp_extension_required = false;
    return new EpoxyClient('wss://relay-boxserver-wisp.onrender.com/wisp/', options);
  })();
}
export function resetTransport() {ready = undefined;}
export async function epoxyFetch(url: string, options?: RequestInit): Promise<Response> {
  // End-to-end browser TLS: the relay forwards encrypted bytes, not HTTP tokens.
  return (await initTransport()).fetch(url, options);
}
