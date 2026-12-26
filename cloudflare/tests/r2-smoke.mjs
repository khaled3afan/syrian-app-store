// Test-only entrypoint. Never deploy with the production R2 binding or namespace.
// Fixed synthetic object paths, one run, no user-upload endpoint or Supabase credentials.
import {ApkQuota} from '../apk-worker.mjs'
import {MAX_APK_BYTES,PART_BYTES,expectedPartBytes} from '../multipart.mjs'
import {mediaKey} from '../media.mjs'
const id='00000000-0000-4000-8000-000000000001',app='00000000-0000-4000-8000-000000000002'
const path=id+'/'+app+'/r2/00000000-0000-4000-8000-000000000003.apk'
const abortPath=id+'/'+app+'/r2/00000000-0000-4000-8000-000000000004.apk'
const warning='synthetic-warning-only'
const count=Math.ceil(MAX_APK_BYTES/PART_BYTES)
const ensure=(condition,message)=>{if(!condition)throw Error(message)}
const image=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1sAAAAASUVORK5CYII='),c=>c.charCodeAt(0))
export class SmokeQuota extends ApkQuota {
  async runStep(){
    if(this.env.TEST_ONLY!=='isolated-r2-smoke')throw Error('test-only guard')
    if(this.running)return {busy:true}
    this.running=true
    try {
      const state=(await this.ctx.storage.get('smoke-state'))||{step:0,checks:[]}
      if(state.done||state.failed)return state
      const step=state.step
      try{
        if(step===0){
          ensure(this.usage().bytes===0,'ledger must be empty')
          ensure(!await this.reserve(path,MAX_APK_BYTES+1),'oversize accepted')
          // Synthetic ledger entry, NOT 9 GB stored in R2.
          this.ctx.storage.sql.exec('INSERT INTO reservations(path,bytes) VALUES (?,?)',warning,9_000_000_000)
          ensure((await this.beginMultipart(path,MAX_APK_BYTES)).ok,'begin failed')
          ensure(this.usage().warning&&this.usage().bytes===9_200_000_000,'9 GB warning incorrect')
          ensure(!(await this.finishMultipart(path)).ok,'incomplete object accepted')
          ensure(!(await this.putMultipartPart(path,1,new ArrayBuffer(1))).ok,'wrong part size accepted')
          state.checks.push('200 MB accepted; oversize, wrong part and incomplete rejected; 9 GB warning only (simulated ledger)')
        }else if(step<=count){
          const bytes=new Uint8Array(expectedPartBytes(MAX_APK_BYTES,step))
          bytes[0]=step;bytes[bytes.length-1]=255-step
          ensure((await this.putMultipartPart(path,step,bytes.buffer)).ok,'part '+step+' failed')
          if(step===1)ensure((await this.putMultipartPart(path,step,bytes.buffer)).ok,'retry failed')
          state.checks.push('R2 part '+step+'/'+count+(step===1?' (retry)':''))
        }else if(step===count+1){
          ensure((await this.finishMultipart(path)).size===MAX_APK_BYTES,'complete failed')
          ensure((await this.finishMultipart(path)).size===MAX_APK_BYTES,'repeat complete failed')
          ensure(await this.verifiedUpload(path,MAX_APK_BYTES),'ledger proof not ready')
          const object=await this.env.APKS.head(path)
          ensure(object?.size===MAX_APK_BYTES,'R2 size mismatch')
          const first=await this.env.APKS.get(path,{range:{offset:0,length:1}})
          const last=await this.env.APKS.get(path,{range:{offset:MAX_APK_BYTES-1,length:1}})
          ensure(new Uint8Array(await first.arrayBuffer())[0]===1&&new Uint8Array(await last.arrayBuffer())[0]===255-count,'stored byte samples mismatch')
          ensure((await this.abortMultipart(path)).completed,'completed abort incorrect')
          state.checks.push('R2 confirmed exact 200 MB, boundary samples, repeated completion and completed-object protection')
        }else if(step===count+2){
          await this.env.APKS.delete(path);ensure(!await this.env.APKS.head(path),'delete failed');this.release(path);this.release(warning)
          ensure(this.usage().bytes===0,'cleanup ledger not empty')
          ensure((await this.beginMultipart(abortPath,91_000_000)).ok,'abort test begin failed')
          ensure((await this.putMultipartPart(abortPath,1,new ArrayBuffer(PART_BYTES))).ok,'abort test part failed')
          state.checks.push('completed file deleted, reservation cleared; second upload initiated')
        }else if(step===count+3){
          ensure((await this.abortMultipart(abortPath)).ok,'abort failed')
          ensure(!await this.env.APKS.head(abortPath)&&this.usage().bytes===0,'abort cleanup failed')
          const imagePath=await mediaKey(app,image,'image/png')
          ensure((await this.storeMedia(imagePath,image.buffer,'image/png')).ok,'image upload failed')
          ensure((await this.storeMedia(imagePath,image.buffer,'image/png')).ok,'image dedup failed')
          ensure(this.usage().files===1&&this.usage().bytes===image.byteLength,'image counted twice')
          const object=await this.env.APKS.get(imagePath)
          ensure(new Uint8Array(await object.arrayBuffer()).every((v,i)=>v===image[i]),'image bytes mismatch')
          await this.env.APKS.delete(imagePath);this.release(imagePath)
          ensure(this.usage().bytes===0&&this.usage().files===0,'final ledger not empty')
          await this.ctx.storage.deleteAlarm()
          state.checks.push('cancelled multipart, image content-addressed deduplication and zero remaining storage')
          state.done=true
        }
        state.step++
      }catch(error){state.failed=true;state.error=String(error?.message||error)}
      await this.ctx.storage.put('smoke-state',state)
      return state
    }finally{this.running=false}
  }
}
export default {async fetch(request,env){
 const u=new URL(request.url)
 const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex,nofollow','Referrer-Policy':'no-referrer'}
 if(env.TEST_ONLY!=='isolated-r2-smoke'||Date.now()>Number(env.TEST_EXPIRES)||u.pathname!=='/'+env.TEST_PATH)return new Response('Not found',{status:404,headers})
 if(request.method==='POST')return Response.json(await env.QUOTA.getByName('only-one-smoke-run').runStep(),{headers})
 if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers})
 return new Response(`<!doctype html><html><head><meta name="robots" content="noindex,nofollow"><title>Isolated R2 smoke</title></head><body><h1>Isolated Syrian App Store R2 test</h1><p>No real APK or user data. One fixed test; cleans up on success.</p><button id="start">Run test</button><pre id="result">Ready</pre><script>document.getElementById('start').onclick=async()=>{document.getElementById('start').disabled=true;const pre=document.getElementById('result');try{for(let n=0;n<30;n++){const r=await fetch(location.pathname,{method:'POST'});if(!r.ok)throw Error('HTTP '+r.status);const state=await r.json();pre.textContent=JSON.stringify(state,null,2);if(state.done||state.failed)break}}catch(e){pre.textContent+='\\n'+e.message}}</script></body></html>`,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
}}
