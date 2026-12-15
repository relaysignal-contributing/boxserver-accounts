import {deviceCodeAuth, minecraftAuth, getProfile} from './auth';
import {restorePairing} from './pairing';
import {loadAccounts, saveAccounts, withAccount, withoutAccount, type SavedAccount} from './account-store';
import {MICROSOFT_APP_NAME} from './oauth-config';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
$('oauth-app').textContent = 'Microsoft identifies this login app as ' + MICROSOFT_APP_NAME + '.';
function browserStorage(name: 'localStorage' | 'sessionStorage') {
  try {return window[name];} catch {return undefined;}
}
const storage = browserStorage('localStorage');
const pairing = restorePairing(location.hash, !!window.opener, browserStorage('sessionStorage'));
let saved = loadAccounts(storage);
// Pairing information belongs in the fragment so it never reaches Render logs.
history.replaceState(null, '', location.pathname);
let account: SavedAccount | null = saved.accounts.find(item => item.user.id === saved.selectedId) || null;
let flow: Awaited<ReturnType<typeof deviceCodeAuth>> | null = null;
let attempt = 0;
let transferTimer: ReturnType<typeof setTimeout> | undefined;
let transferSaveError = '';
const status = (message: string, error = false) => {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
};
$('pairing').textContent = pairing
  ? 'Connected to game: ' + (pairing.returnOrigin === 'null' ? 'local HTML file on your computer' : pairing.returnOrigin)
  : 'To connect an account to the game, open this page using Add a Microsoft Account inside the updated client.';

function renderAccounts() {
  const select = $('saved-accounts') as HTMLSelectElement;
  select.replaceChildren();
  for (const item of saved.accounts) select.add(new Option(item.user.name, item.user.id));
  select.value = account?.user.id || '';
  $('saved-section').hidden = saved.accounts.length === 0;
  $('player').textContent = account?.user.name || 'No account signed in';
  const remembered = account && saved.accounts.some(item => item.user.id === account!.user.id);
  $('profile-state').textContent = account ? (remembered ? 'Account saved in this browser' : 'Signed in for this visit') : 'Your account stays in your browser';
  $('indicator').classList.toggle('active', !!account);
  $('signout').hidden = !account;
  $('use').hidden = !account || !pairing;
  ($('use') as HTMLButtonElement).disabled = false;
}
function rememberAccount() {
  if (!account) return;
  const current = loadAccounts(storage);
  const remember = ($('remember') as HTMLInputElement).checked;
  if (!remember && !current.accounts.some(item => item.user.id === account!.user.id)) return;
  const next = remember
    ? withAccount(current, account) : withoutAccount(current, account.user.id);
  saveAccounts(storage, next);
  saved = next;
}
renderAccounts();
if (account) status('Welcome back, ' + account.user.name + '. Your account was restored from this browser.');
$('saved-accounts').onchange = () => {
  ++attempt; flow?.cancel(); flow = null; clearTimeout(transferTimer);
  $('device').hidden = true; ($('signin') as HTMLButtonElement).disabled = false;
  const id = ($('saved-accounts') as HTMLSelectElement).value;
  account = saved.accounts.find(item => item.user.id === id) || null;
  saved = {...saved, selectedId: account?.user.id || null};
  ($('remember') as HTMLInputElement).checked = true;
  try {saveAccounts(storage, saved); status('Selected ' + account?.user.name + '.');}
  catch (error) {status((error as Error).message, true);}
  renderAccounts();
};
$('remember').onchange = () => {
  if (!account) return;
  try {
    rememberAccount();
    status(($('remember') as HTMLInputElement).checked ? 'Account saved in this browser.' : 'Account will only be kept for this visit.');
  } catch (error) {status((error as Error).message, true);}
  renderAccounts();
};

$('signin').onclick = async () => {
  const current = ++attempt;
  ($('signin') as HTMLButtonElement).disabled = true;
  status('Starting Microsoft sign-in…');
  try {
    flow = await deviceCodeAuth(message => {
      if (current === attempt) $('poll-status').textContent = message;
    });
    if (current !== attempt) {flow.cancel(); return;}
    $('code').textContent = flow.code;
    const link = $('microsoft') as HTMLAnchorElement;
    link.href = flow.url;
    $('expiry').textContent = 'This code expires at ' + new Date(flow.expiresAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) + '.';
    $('device').hidden = false;
    $('poll-status').textContent = 'Keep this page open while signing in. Return here after Microsoft says you can close its window.';
    status('Waiting for you to finish signing in on Microsoft’s site…');
    const ms = await flow.token;
    if (current !== attempt) return;
    $('device').hidden = true;
    status('Checking your Xbox permissions and Minecraft Java profile…');
    const token = await minecraftAuth(ms);
    const user = await getProfile(token);
    if (current !== attempt) return;
    account = {user, token, ms};
    let saveError = '';
    try {rememberAccount();} catch (error) {saveError = (error as Error).message;}
    renderAccounts();
    const ready = pairing ? 'Choose Use this account in game to activate it.' : 'Open this page from the game to connect this account.';
    status(saveError || ('Signed in as ' + user.name + '. ' + ready), !!saveError);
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
$('check-signin').onclick = () => {
  if (!flow) return;
  $('poll-status').textContent = 'Checking the same sign-in code again…';
  flow.checkNow();
};
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') flow?.checkNow();
});
window.addEventListener('focus', () => flow?.checkNow());
$('cancel').onclick = () => {
  ++attempt; flow?.cancel(); flow = null; $('device').hidden = true;
  ($('signin') as HTMLButtonElement).disabled = false;
  status('Sign-in cancelled.');
};
$('use').onclick = async () => {
  if (!account || !pairing || !window.opener || window.opener.closed) {
    status('The game window is no longer connected. Start again from the game.', true); return;
  }
  const selected = account;
  const currentAttempt = attempt;
  ($('use') as HTMLButtonElement).disabled = true;
  status('Checking your saved Minecraft session…');
  try {
    let token = selected.token;
    let user;
    try {user = await getProfile(token);}
    catch {token = await minecraftAuth(selected.ms); user = await getProfile(token);}
    if (user.id !== selected.user.id) throw new Error('The saved session does not match this account. Please sign in again.');
    if (account !== selected || currentAttempt !== attempt) return;
    account = {user, token, ms: selected.ms};
    transferSaveError = '';
    try {rememberAccount();} catch (error) {transferSaveError = (error as Error).message;}
    status('Sending this account to the connected game…');
    // file:// has an opaque origin; pair nonce and source-window checks protect it.
    window.opener.postMessage({type:'boxclient-account', nonce:pairing.nonce, account}, pairing.returnOrigin === 'null' ? '*' : pairing.returnOrigin);
    transferTimer = setTimeout(() => {
      ($('use') as HTMLButtonElement).disabled = false;
      status('The game did not confirm the account. Keep the game open and try again.', true);
    }, 8000);
  } catch {
    if (account !== selected || currentAttempt !== attempt) return;
    ($('use') as HTMLButtonElement).disabled = false;
    status('Your account is still saved, but its session could not be verified. If it expired, use Add a Microsoft Account to sign in again.', true);
  }
};
window.addEventListener('message', event => {
  const originMatches = pairing && (event.origin === pairing.returnOrigin ||
    (pairing.returnOrigin === 'null' && event.origin === 'file://'));
  if (!pairing || event.source !== window.opener || !originMatches ||
      event.data?.type !== 'boxclient-account-accepted' || event.data.nonce !== pairing.nonce) return;
  clearTimeout(transferTimer);
  $('use').hidden = true;
  status('Account activated in your game. ' + (transferSaveError || 'You can close this window.'), !!transferSaveError);
});
$('signout').onclick = () => {
  ++attempt; flow?.cancel(); flow = null; clearTimeout(transferTimer);
  if (account) {
    const next = withoutAccount(loadAccounts(storage), account.user.id);
    try {saveAccounts(storage, next);}
    catch (error) {status((error as Error).message, true); return;}
    saved = next;
  }
  account = saved.accounts.find(item => item.user.id === saved.selectedId) || null;
  $('device').hidden = true;
  ($('signin') as HTMLButtonElement).disabled = false;
  renderAccounts();
  status('Account removed from this browser. Accounts already saved in the game can be removed in its settings.');
};
window.addEventListener('pagehide', () => {flow?.cancel();});
