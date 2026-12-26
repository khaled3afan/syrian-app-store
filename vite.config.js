import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
const icons=JSON.parse(readFileSync(new URL('./scripts/pwa-icons.json',import.meta.url),'utf8'))
const pwaIcons={name:'store-pwa-icons',generateBundle(){for(const [fileName,base64] of Object.entries(icons))this.emitFile({type:'asset',fileName,source:Buffer.from(base64,'base64')})}}
// The isolated demo must never request external fonts, even on a local static server.
const syntheticOfflineFonts={name:'synthetic-offline-fonts',enforce:'pre',transform(code,id){
 if(!id.endsWith('/src/styles.css'))return null
 return code.replace(/@import\s+url\(['"]https:\/\/fonts\.googleapis\.com\/[^'"]+['"]\);\s*/g,'')
}}
export default defineConfig(({mode})=>({ plugins: [react(),pwaIcons,...(mode==='synthetic-preview'?[syntheticOfflineFonts]:[])], base: mode==='synthetic-preview'||process.env.VITE_BASE_PATH==='/'?'/':'/syrian-app-store/', resolve:{alias:mode==='synthetic-preview'?[{find:'./lib/supabase',replacement:fileURLToPath(new URL('./src/preview/client.js',import.meta.url))}]:[]}, build:{rollupOptions:{output:{manualChunks(id){if(id.includes('/node_modules/@supabase/'))return 'supabase';if(/\/node_modules\/(react|react-dom|scheduler)\//.test(id))return 'react'}}}} }))
