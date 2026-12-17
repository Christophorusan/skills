// node build.mjs /path/to/stageshow (0.1.0, after npm ci)
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
if(!process.argv[2]) throw Error('Pass the path to the Stageshow skill directory.')
const here=fileURLToPath(new URL('.',import.meta.url))
const src=path.resolve(process.argv[2])
const {build}=createRequire(path.join(src,'package.json'))('esbuild')
await build({entryPoints:[path.join(here,'mount.tsx')],outfile:path.resolve(here,'../oslo/demo.js'),
  bundle:true, minify:true, jsx:'automatic', target:'es2022', format:'iife', legalComments:'inline',
  banner:{js:'/*! Uses Stageshow © 2026 Benji Taylor, React and Lucide. See adjacent license files. */'},
  nodePaths:[path.join(src,'node_modules')], define:{'process.env.NODE_ENV':'"production"'},
  alias:{stageshow:src}
})
for(const [f,name] of [['LICENSE','stageshow'],['node_modules/react/LICENSE','react'],['node_modules/lucide-react/LICENSE','lucide']])
  fs.copyFileSync(path.join(src,f),path.resolve(here,'../oslo',name+'-license.txt'))
