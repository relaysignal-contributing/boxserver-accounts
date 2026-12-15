import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
await mkdir('dist', {recursive: true});
await cp('public', 'dist', {recursive: true});
await build({entryPoints:['src/page.ts'], outfile:'dist/account.js', bundle:true, minify:true,
  format:'esm', target:'es2022', legalComments:'inline'});
console.log('Built browser-only Microsoft account page and client downloads.');
