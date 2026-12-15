import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
const clientId = process.env.MICROSOFT_CLIENT_ID || 'c36a9fb6-4f2a-41ff-90bd-ae7cc92031eb';
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId)) {
  throw new Error('MICROSOFT_CLIENT_ID must be an Application (client) ID, not a client secret.');
}
const appName = process.env.MICROSOFT_APP_NAME || (process.env.MICROSOFT_CLIENT_ID ? 'Boxserver' : 'Prism Launcher');
await mkdir('dist', {recursive: true});
await cp('public', 'dist', {recursive: true});
await build({entryPoints:['src/page.ts'], outfile:'dist/account.js', bundle:true, minify:true,
  define:{__MICROSOFT_CLIENT_ID__:JSON.stringify(clientId),__MICROSOFT_APP_NAME__:JSON.stringify(appName)},
  format:'esm', target:'es2022', legalComments:'inline'});
console.log('Built browser-only Microsoft account page and client downloads.');
