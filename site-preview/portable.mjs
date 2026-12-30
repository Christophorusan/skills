// Generate a standalone copy of the guide with its screenshots and skill ZIP.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const directory = fileURLToPath(new URL('oslo/', import.meta.url));
const destination = process.argv[2];
if (!destination) throw Error('Pass the destination HTML filename.');

const read = name => fs.readFileSync(path.join(directory, name));
const dataUrl = (name, type) => 'data:' + type + ';base64,' + read(name).toString('base64');
const tour = ['outreach', 'due', 'check', 'assign', 'owned'];
const screens = Object.fromEntries([...tour, 'traders', 'vaults', 'markets', 'contacts', 'fees', 'dex'].flatMap(name => [name, 'phone-' + name])
  .map(name => [name, dataUrl('shots/' + name + '.png', 'image/png')]));
const release = read('Oslo-Crypto.zip');
const digest = createHash('sha256').update(release).digest('hex');
if (!read('setup.md').toString().includes('SHA-256: ' + digest)) throw Error('Setup and ZIP differ. Rebuild with node site-preview/package.mjs.');
const zip = release.toString('base64');
let html = read('index.html').toString().replace(/<noscript>.*?<\/noscript>/g,'').replaceAll('logos/hyperliquid.webp', dataUrl('logos/hyperliquid.webp','image/webp')).replaceAll('logos/oslo-dots.svg', dataUrl('logos/oslo-dots.svg', 'image/svg+xml'));
for (const name of ['outreach', 'traders', 'phone-traders', 'guide', 'contacts', 'draft', 'protocol', 'markets', 'phone-guide', 'phone-draft', 'phone-contacts', 'phone-markets']) {
  const file = 'shots/' + name + '.png';
  html = html.replaceAll(file, dataUrl(file, 'image/png'));
}
html = html.replace('<link rel="stylesheet" href="followups.css">', () => '<style>'+read('followups.css')+'</style>')
  .replace('<script type="module" src="followups.js"></script>', () => '<script type="module">'+read('followups.js')+'</script>');
const profileCode = read('profiles.js').toString().replace("img.src = file;", "img.src = embeddedAssets[file] || file;");
const assets = Object.fromEntries(['profiles/borsa.png','profiles/kirby.webp','profiles/nmtd.jpg','profiles/bizyugo.png','logos/hyperliquid.webp']
  .map(file=>[file,dataUrl(file, 'image/'+file.split('.').pop().replace('jpg','jpeg'))]));
for (const [file,url] of Object.entries(assets)) {
  html = html.replaceAll('src="'+file+'"', 'src="'+url+'"');
}
html = html.replace('<link rel="stylesheet" href="profiles.css">', () => '<style>'+read('profiles.css')+'</style>')
  .replace("import { mountExample } from './profiles.js';", () => 'const embeddedAssets='+JSON.stringify(assets)+';\n'+profileCode);
html = html.replace('<script>', () => `<script>
window.osloScreens = ${JSON.stringify(screens)};
const skillZip = Uint8Array.from(atob(${JSON.stringify(zip)}), character => character.charCodeAt(0));
const downloadUrl = URL.createObjectURL(new Blob([skillZip], {type: 'application/zip'}));
const kitDownload = URL.createObjectURL(new Blob([Uint8Array.from(atob(${JSON.stringify(read('Oslo-UI-Kit.zip').toString('base64'))}), c=>c.charCodeAt(0))], {type:'application/zip'}));
for (const link of document.querySelectorAll('a[download]')) link.href = link.download==='Oslo-UI-Kit.zip' ? kitDownload : downloadUrl;
const standalone = URL.createObjectURL(new Blob([document.querySelector('iframe.intro').srcdoc], {type:'text/html'}));
for (const link of document.querySelectorAll('a[href="kit.html"]')) link.href = standalone;
`);
const frame = read('kit.html').toString().replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
html = html.replaceAll('src="kit.html"', () => 'srcdoc="' + frame + '"');
fs.writeFileSync(destination, html);
console.log(destination);
