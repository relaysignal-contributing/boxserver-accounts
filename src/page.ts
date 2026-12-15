import {deviceCodeAuth, minecraftAuth, getProfile} from './auth';
import {parsePairing} from './pairing';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pairing = parsePairing(location.hash, !!window.opener);
// Pairing information belongs in the fragment so it never reaches Render logs.
history.replaceState(null, '', location.pathname);
let account: {user: Awaited<ReturnType<typeof getProfile>>; token: string; ms: string} | null = null;
let flow: Awaited<ReturnType<typeof deviceCodeAuth>> | null = null;
let attempt = 0;
let transferTimer: ReturnType<typeof setTimeout> | undefined;
const status = (message: string, error = false) => {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
};
$('pairing').textContent = pairing
  ? 'Connected to game: ' + (pairing.returnOrigin === 'null' ? 'local HTML file on your computer' : pairing.returnOrigin)
  : 'To connect an account to the game, open this page using Add a Microsoft Account inside the updated client.';

$('signin').onclick = async () => {
  const current = ++attempt;
  ($('signin') as HTMLButtonElement).disabled = true;
  status('Starting Microsoft sign-in…');
  try {
    flow = await deviceCodeAuth();
    if (current !== attempt) {flow.cancel(); return;}
    $('code').textContent = flow.code;
    const link = $('microsoft') as HTMLAnchorElement;
    link.href = flow.url;
    $('expiry').textContent = 'This code expires at ' + new Date(flow.expiresAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) + '.';
    $('device').hidden = false;
    status('Waiting for you to finish signing in on Microsoft’s site…');
    const ms = await flow.token;
    if (current !== attempt) return;
    $('device').hidden = true;
    status('Checking your Xbox permissions and Minecraft Java profile…');
    const token = await minecraftAuth(ms);
    const user = await getProfile(token);
    if (current !== attempt) return;
    account = {user, token, ms};
    $('player').textContent = user.name;
    $('profile-state').textContent = 'Minecraft Java profile verified';
    $('indicator').classList.add('active');
    $('signin').hidden = true;
    $('signout').hidden = false;
    $('use').hidden = !pairing;
    status(pairing ? 'Signed in. Choose Use this account in game to activate it.' : 'Signed in here. Open this page from the game to connect your account to that client.');
  } catch (error) {
    if (current !== attempt) return;
    $('device').hidden = true;
    status(error instanceof Error ? error.message : 'Sign-in failed. Please try again.', true);
  } finally {
    if (current === attempt) {flow = null; ($('signin') as HTMLButtonElement).disabled = false;}
  }
};
$('copy').onclick = async () => {
  try {await navigator.clipboard.writeText($('code').textContent || ''); status('Code copied. Enter it on Microsoft’s site.');}
  catch {status('Select and copy the code above.');}
};
$('cancel').onclick = () => {
  ++attempt; flow?.cancel(); flow = null; $('device').hidden = true;
  ($('signin') as HTMLButtonElement).disabled = false;
  status('Sign-in cancelled.');
};
$('use').onclick = () => {
  if (!account || !pairing || !window.opener || window.opener.closed) {
    status('The game window is no longer connected. Start again from the game.', true); return;
  }
  ($('use') as HTMLButtonElement).disabled = true;
  status('Sending this account to the connected game…');
  // file:// has an opaque origin; pair nonce and source-window checks protect it.
  window.opener.postMessage({type:'boxclient-account', nonce:pairing.nonce, account}, pairing.returnOrigin === 'null' ? '*' : pairing.returnOrigin);
  transferTimer = setTimeout(() => {
    ($('use') as HTMLButtonElement).disabled = false;
    status('The game did not confirm the account. Keep the game open and try again.', true);
  }, 8000);
};
window.addEventListener('message', event => {
  const originMatches = pairing && (event.origin === pairing.returnOrigin ||
    (pairing.returnOrigin === 'null' && event.origin === 'file://'));
  if (!pairing || event.source !== window.opener || !originMatches ||
      event.data?.type !== 'boxclient-account-accepted' || event.data.nonce !== pairing.nonce) return;
  clearTimeout(transferTimer);
  account = null;
  $('use').hidden = true;
  status('Account activated in your game. You can close this window.');
});
$('signout').onclick = () => {
  ++attempt; flow?.cancel(); flow = null; account = null; clearTimeout(transferTimer);
  $('player').textContent = 'No account signed in';
  $('profile-state').textContent = 'Your account stays in your browser';
  $('indicator').classList.remove('active');
  $('signin').hidden = false; ($('signin') as HTMLButtonElement).disabled = false;
  $('use').hidden = true; ($('use') as HTMLButtonElement).disabled = false; $('signout').hidden = true;
  status('Signed out of this page. To remove an account saved in the game, use Remove account in its settings.');
};
window.addEventListener('pagehide', () => {flow?.cancel(); account = null;});
