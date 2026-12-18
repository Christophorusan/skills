// Compile the same kit used by the running app into an offline, single-file example.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

const dir = fileURLToPath(new URL('../skills/oslo/app/public/kit/',import.meta.url));
const read = file => fs.readFileSync(path.join(dir,file),'utf8');
const css = [...read('styles.css').matchAll(/@import url\("\.\/([\w-]+\.css)"\);/g)].map(match=>match[1]);
const modules = ['index.js','examples.js','playground.js'];
export const kitFiles = [...modules,...css,'styles.css','playground.css','playground.html','README.md','package.json','LICENSE'];
export function buildKit(out) {
  const script = modules.map(file=>read(file).replace(/^import .*;$/gm,'')).join('\n');
  const html = read('playground.html')
    .replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+css.map(read).join('\n')+'</style>')
    .replace('<link rel="stylesheet" href="playground.css">',()=>'<style>'+read('playground.css')+'</style>')
    .replace('<script type="module" src="playground.js"></script>',()=>'<script type="module">'+script+'</script>');
  fs.writeFileSync(path.join(out,'kit.html'),html);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'oslo-ui-'));
  try {
    fs.mkdirSync(path.join(tmp,'kit'));
    for(const file of kitFiles) fs.copyFileSync(path.join(dir,file),path.join(tmp,'kit',file));
    fs.writeFileSync(path.join(tmp,'Open playground.html'),html);
    execFileSync('zip',['-Xqr','bundle.zip','kit','Open playground.html'],{cwd:tmp});
    fs.copyFileSync(path.join(tmp,'bundle.zip'),path.join(out,'Oslo-UI-Kit.zip'));
  } finally {fs.rmSync(tmp,{recursive:true,force:true})}
}
