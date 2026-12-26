import {build} from 'vite'
import {readFile,writeFile,rm,readdir} from 'node:fs/promises'
const outDir='dist-preview'
await build({mode:'synthetic-preview',build:{outDir,emptyOutDir:true}})
const index=outDir+'/index.html'
const html=(await readFile(index,'utf8')).replace('</head>','<meta name="robots" content="noindex,nofollow"></head>').replace(/<link rel="manifest"[^>]+>/,'')
await writeFile(index,html)
await writeFile(outDir+'/robots.txt','User-agent: *\nDisallow: /\n')
await writeFile(outDir+'/_headers',`/*
  X-Robots-Tag: noindex, nofollow
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Content-Security-Policy: default-src 'self'; connect-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'self'
`)
for(const file of ['_routes.json','manifest.webmanifest','sw.js'])await rm(outDir+'/'+file,{force:true})
for(const file of await readdir(outDir+'/assets')){
 if(!file.endsWith('.js'))continue
 const data=await readFile(outDir+'/assets/'+file,'utf8')
 if(/motqn-preview\.workers\.dev|\.supabase\.co/.test(data))throw Error('Unexpected production endpoint in preview bundle: '+file)
}
console.log('Synthetic preview built, offline adapter only; no production endpoints, no indexing, no service worker.')
