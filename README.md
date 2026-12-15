# Boxserver accounts

Browser-only Microsoft device-code sign-in for the Boxclient 26.3 Wispcraft integration.
Hosted on Render as a static site. No account API, database, password form, server-side
token storage, analytics, or token-bearing URLs. Account tokens are held in the page's
memory until the user explicitly sends them to the paired game window. The game saves
the selected session locally in its existing Wispcraft account store.

## Usage

Download `/downloads/boxclient-26.3-wispcraft.zip`, extract and open its HTML. Open
Multiplayer → Relays → Wisp Settings → Settings → Add a Microsoft Account. Complete the
Microsoft device-code flow in the hosted window, then click **Use this account in game**.
Choose the **Wisp** transport with a normal Java server hostname for online servers.
Expired sessions require signing in again. Removing an account clears it from the game;
signing out of the hosted page only clears that page's memory.

Direct visits to the page can verify a profile, but cannot activate a session in an
unpaired game. The popup must remain connected to its originating game window.
Tokens are never offered for download or copied to the clipboard.

## Build and deployment

Node 22 or newer. `npm ci`, `npm test`, `npm run build`. For local preview use `npm start`.
Render static site: build command `npm ci --include=dev && npm test && npm run build`,
publish directory `dist`, branch `main`. No secrets or environment variables required.
The ZIP in `public/downloads` is a prebuilt artifact produced by the included client
integration; update it when the client changes. Original game binaries remain under
their original licensing terms.

## Authentication and security

Microsoft OAuth public-client ID is the existing upstream Wispcraft ID
`c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb`, not a client secret. Microsoft owns the sign-in UI.
Microsoft, Xbox, XSTS and Minecraft requests run over browser TLS using Epoxy and the
Boxserver Wisp relay. The relay forwards TLS ciphertext. The page validates Java profile
availability; Xbox family/multiplayer restrictions and Microsoft application approval
requirements remain enforced. A new app registration may require Minecraft API approval;
deployment alone cannot grant that approval.

The game generates a 256-bit nonce and accepts accounts only from the fixed deployed
origin, exact popup window and nonce. The page shows the receiving game origin and sends
only after an explicit user click. File-based clients have the opaque origin `null`;
the nonce and exact source window still apply. Never approve sign-in for an unfamiliar
game window. The nonce is in a URL fragment (not sent to Render) and removed on load.
No token is included in URLs, logs or error text. The CSP allows only the local bundle
and the fixed Wisp relay. External Microsoft links use `noopener noreferrer`.

## Source and licenses

Authentication code is adapted from [MercuryWorkshop/wispcraft](https://github.com/MercuryWorkshop/wispcraft)
commit `64077e47dcb7dac3295cd4c5aa72a2750c5b2a4b` (upstream package declares ISC).
Changes: finite polling, slowdown/cancellation/expiry handling, safe errors, browser-only
hosted UI, paired game transfer and client downloads.

This site's new source is AGPL-3.0-only; see LICENSE. Its unmodified Epoxy TLS 2.1.20-1
dependency is AGPL-3.0-only: [complete upstream source](https://github.com/MercuryWorkshop/epoxy-tls).
`qr` is MIT. Corresponding source and exact dependency versions are available in this
repository; the client ZIP additionally includes its integration source and Epoxy license.
