# Boxserver accounts

Browser-only Microsoft device-code sign-in for the Boxclient 26.3 Wispcraft integration.
Hosted on Render as a static site. No account API, database, password form, server-side
token storage, analytics, or token-bearing URLs. With **Remember accounts in this
browser** enabled, verified profiles and their session tokens are saved in this
browser's local storage and restored when the page reopens. Disable it for a session
that lasts only for the current visit. Accounts are sent to the paired game window
only after an explicit click. The game saves its selected session separately in its
existing Wispcraft account store.

## Usage

Download `/downloads/boxclient-26.3-wispcraft.zip`, extract and open its HTML. Open
Multiplayer → Relays → Wisp Settings → Settings → Add a Microsoft Account. Complete the
Microsoft device-code flow in the hosted window, then click **Use this account in game**.
Choose the **Wisp** transport with a normal Java server hostname for online servers.
Saved accounts remain listed when sessions expire; sign in again to renew an expired
session. The saved-session list is checked before sending an account to the game.
**Remove this account** deletes that account from this browser's saved list. Removing
an account in the game separately clears it from the game's account store. Clearing
site data or using a different browser will not carry saved accounts across.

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
`c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb`, not a client secret. Microsoft displays that
registration as **Prism Launcher**. Microsoft owns the sign-in UI and its app name.
To use your own **Boxserver** registration, set the build environment variables
`MICROSOFT_CLIENT_ID` to its public Application (client) ID and
`MICROSOFT_APP_NAME=Boxserver`, then redeploy. The registration must support personal
Microsoft accounts and public-client device-code authentication, and must have any
required Minecraft API approval. No client secret belongs in this browser bundle.
Changing `MICROSOFT_APP_NAME` alone only changes this site's explanatory label; it
cannot rename the Microsoft consent screen or another publisher's app registration.
Microsoft, Xbox, XSTS and Minecraft requests run over browser TLS using Epoxy and the
Boxserver Wisp relay. The relay forwards TLS ciphertext. The page validates Java profile
availability; Xbox family/multiplayer restrictions and Microsoft application approval
requirements remain enforced. A new app registration may require Minecraft API approval;
deployment alone cannot grant that approval.

The game generates a 256-bit nonce and accepts accounts only from the fixed deployed
origin, exact popup window and nonce. The page shows the receiving game origin and sends
only after an explicit user click. File-based clients have the opaque origin `null`;
the nonce and exact source window still apply. Never approve sign-in for an unfamiliar
game window. The nonce is in a URL fragment (not sent to Render), removed on load, and
retained in that popup's session storage for up to twenty minutes to survive a reload.
No token is included in URLs, logs or error text. The CSP allows only the local bundle
and the fixed Wisp relay. External Microsoft links use `noopener noreferrer`.

## Source and licenses

Authentication code is adapted from [MercuryWorkshop/wispcraft](https://github.com/MercuryWorkshop/wispcraft)
commit `64077e47dcb7dac3295cd4c5aa72a2750c5b2a4b` (upstream package declares ISC).
Changes: finite polling, slowdown/cancellation/expiry handling, safe errors, browser-only
hosted UI, paired game transfer and client downloads.
Confirmation requests and their response bodies have a deadline. Stalled checks reconnect
the Wisp transport and retry, then report a clear error after three consecutive failures.
The page shows confirmation progress and supports an explicit check after Microsoft
finishes sign-in. Manual checks and focus events still respect Microsoft's polling interval.

This site's new source is AGPL-3.0-only; see LICENSE. Its unmodified Epoxy TLS 2.1.20-1
dependency is AGPL-3.0-only: [complete upstream source](https://github.com/MercuryWorkshop/epoxy-tls).
`qr` is MIT. Corresponding source and exact dependency versions are available in this
repository; the client ZIP additionally includes its integration source and Epoxy license.
