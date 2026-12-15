// The consent-screen name belongs to the Microsoft app registration.
// These build constants configure its public ID; no client secret is used.
declare const __MICROSOFT_CLIENT_ID__: string;
declare const __MICROSOFT_APP_NAME__: string;
export const MICROSOFT_CLIENT_ID = typeof __MICROSOFT_CLIENT_ID__ !== 'undefined'
  ? __MICROSOFT_CLIENT_ID__ : 'c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb';
export const MICROSOFT_APP_NAME = typeof __MICROSOFT_APP_NAME__ !== 'undefined'
  ? __MICROSOFT_APP_NAME__ : 'Prism Launcher';
