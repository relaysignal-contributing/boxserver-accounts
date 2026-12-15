import type {UserInfo} from './auth';

export type SavedAccount = {user: UserInfo; token: string; ms: string};
export type AccountState = {accounts: SavedAccount[]; selectedId: string | null};
type BrowserStorage = Pick<Storage, 'getItem' | 'setItem'>;
export const ACCOUNT_KEY = 'boxserver.accounts.v1';

function validAccount(value: any): value is SavedAccount {
  return /^[0-9a-f]{32}$/i.test(value?.user?.id || '') &&
    /^[a-z0-9_]{1,16}$/i.test(value?.user?.name || '') &&
    typeof value?.token === 'string' && value.token.length > 0 && value.token.length < 32768 &&
    typeof value?.ms === 'string' && value.ms.length > 0 && value.ms.length < 32768;
}

export function loadAccounts(storage?: BrowserStorage): AccountState {
  try {
    const data = JSON.parse(storage?.getItem(ACCOUNT_KEY) || 'null');
    if (data?.version !== 1 || !Array.isArray(data.accounts)) return {accounts: [], selectedId: null};
    const accounts: SavedAccount[] = data.accounts.filter(validAccount);
    const selectedId = accounts.some(account => account.user.id === data.selectedId)
      ? data.selectedId : accounts[0]?.user.id || null;
    return {accounts, selectedId};
  } catch {return {accounts: [], selectedId: null};}
}

export function saveAccounts(storage: BrowserStorage | undefined, state: AccountState) {
  try {
    if (!storage) throw new Error();
    storage.setItem(ACCOUNT_KEY, JSON.stringify({version: 1, ...state}));
  } catch {
    throw new Error('This browser could not save your account. Allow site storage to remember it after closing this page.');
  }
}

export function withAccount(state: AccountState, account: SavedAccount): AccountState {
  if (!validAccount(account)) throw new Error('Minecraft returned an invalid account. Please sign in again.');
  const accounts = state.accounts.filter(saved => saved.user.id !== account.user.id);
  return {accounts: [...accounts, account], selectedId: account.user.id};
}

export function withoutAccount(state: AccountState, id: string): AccountState {
  const accounts = state.accounts.filter(account => account.user.id !== id);
  return {accounts, selectedId: state.selectedId === id ? accounts[0]?.user.id || null : state.selectedId};
}
