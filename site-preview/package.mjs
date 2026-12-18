// Build from the release sources in this checkout. Never zip a running installation.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {kitFiles, buildKit} from './kit.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'site-preview/oslo/Oslo-Crypto.zip');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'oslo-kit-'));
const files=execFileSync('git',['ls-files','-z','--','skills/oslo/'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const required=[...kitFiles.map(name=>'app/public/kit/'+name),'app/public/discover.js','app/public/hl-snapshot.js','scripts/hyperliquid-directory.mjs','Start here.txt','scripts/handoff.mjs','app/start.mjs','app/fixtures/paper.mjs','app/lib/access.mjs','app/public/access.js','app/scripts/crypto-test.mjs','SKILL.md','app/package-lock.json'];
try{
  execFileSync(process.execPath,[path.join(root,'site-preview/check-kit.mjs')],{stdio:'inherit'});
  buildKit(path.dirname(out));
  const names=new Set([...files.map(f=>f.slice('skills/oslo/'.length)).filter(name=>name!=='Open Oslo.command'), ...required, 'LICENSE']);
  for(const name of [...names].sort()){
    const from=name==='LICENSE'?path.join(root,name):path.join(root,'skills/oslo',name);
    if(!fs.lstatSync(from).isFile() || name.includes('..') || /(^|\/)(node_modules|\.oslo|\.env(?!\.example$)|oslo\.config\.yaml)|\.(log|db|sqlite|pem|key|zip)$/i.test(name) ||
      (/\.csv$/i.test(name) && !['app/contacts-template.csv','app/fixtures/coffee-shop/contacts.csv'].includes(name)) ||
      (/connectors\/custom\//.test(name) && !/\/\.git(ignore|keep)$/.test(name)))
        throw Error('Unexpected release path '+name);
    const to=path.join(tmp,'oslo',name);
    fs.mkdirSync(path.dirname(to),{recursive:true});
    fs.copyFileSync(from,to);
  }
  execFileSync('zip',['-q','-X','-r','kit.zip','oslo'],{cwd:tmp});
  execFileSync('unzip',['-tq','kit.zip'],{cwd:tmp});
  fs.copyFileSync(path.join(tmp,'kit.zip'),out);
  const hash=createHash('sha256').update(fs.readFileSync(out)).digest('hex');
  const setup=fs.readFileSync(path.join(root,'site-preview/setup-template.md'),'utf8').replace('RELEASE_HASH',hash);
  fs.writeFileSync(path.join(path.dirname(out),'setup.md'),setup);
  console.log(names.size+' files in '+out+'\nSHA-256 '+createHash('sha256').update(fs.readFileSync(out)).digest('hex'));
} finally {fs.rmSync(tmp,{recursive:true,force:true})}
