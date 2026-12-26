import test from 'node:test'
import assert from 'node:assert/strict'
import {imageDimensions,compressImagePreview,originalImageUrl,loadOriginalImage} from '../src/features/imageMedia.js'

test('image variants preserve aspect ratio and never upscale',()=>{
  assert.deepEqual(imageDimensions(1080,2400,1280),{width:576,height:1280})
  assert.deepEqual(imageDimensions(100,120,256),{width:100,height:120})
  assert.throws(()=>imageDimensions(100000,100000,1280))
})
test('preview compression returns WebP and does not mutate the source blob',async()=>{
  const original=new Blob(['original bytes'],{type:'image/png'})
  let closed=false,drawn=false
  const result=await compressImagePreview(original,'icon',{decode:async()=>({width:512,height:256,close(){closed=true}}),makeCanvas:()=>({
    getContext:()=>({clearRect(){},drawImage(){drawn=true}}),
    toBlob(cb,type){assert.equal(this.width,256);assert.equal(this.height,128);cb(new Blob(['webp'],{type}))}
  })})
  assert.equal(result.type,'image/webp')
  assert.equal(await original.text(),'original bytes')
  assert.equal(closed,true);assert.equal(drawn,true)
})
test('image validation rejects SVG and original variant ignores unsafe or duplicate URL',async()=>{
  await assert.rejects(()=>compressImagePreview(new Blob(['svg'],{type:'image/svg+xml'})))
  assert.equal(originalImageUrl('https://a.test/preview.webp','javascript:alert(1)'),null)
  assert.equal(originalImageUrl('https://a.test/preview.webp','https://a.test/preview.webp'),null)
  assert.equal(originalImageUrl('https://a.test/preview.webp','https://a.test/full.png'),'https://a.test/full.png')
})
test('full image is upgraded only on successful load and falls back if unavailable',()=>{
  let image,seen=[]
  const url='https://store.test/full.png'
  const opts={createImage:()=>image={naturalWidth:1080,naturalHeight:2400,removeAttribute(){}},onReady:v=>seen.push(v),onFallback:()=>seen.push('fallback')}
  loadOriginalImage(url,opts)
  assert.deepEqual(seen,[])
  image.onerror()
  assert.deepEqual(seen,['fallback'])
  loadOriginalImage(url,opts)
  image.onload()
  assert.deepEqual(seen,['fallback',url])
})
test('slow or cancelled original image never replaces fallback',async()=>{
  let image,seen=[]
  const opts={timeout:5,createImage:()=>image={naturalWidth:1080,naturalHeight:2400,removeAttribute(){}},onReady:()=>seen.push('ready'),onFallback:()=>seen.push('fallback')}
  loadOriginalImage('https://store.test/full.png',opts)
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.deepEqual(seen,['fallback'])
  const cancel=loadOriginalImage('https://store.test/full.png',opts);cancel()
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.deepEqual(seen,['fallback'])
})

import {prepareAppMedia,saveImageVariant,imageWorkPending,galleryWorkPending} from '../src/features/imageStorage.js'
import {storeImageUrl,validRaster,readMediaBody,mediaKey} from '../cloudflare/media.mjs'
const png=new Blob([new Uint8Array([137,80,78,71,13,10,26,10,...new Array(16).fill(0)])],{type:'image/png'})
const preview=new Blob(['preview'],{type:'image/webp'})
test('import saves only preview and preserves original store URL; manual saves exact original blob',async()=>{
  const events=[]
  const options={fetchImage:async()=>png,compress:async original=>{assert.equal(original,png);return preview},upload:async(_c,_id,blob,_kind,variant)=>{events.push([blob,variant]);return 'https://local.test/'+variant}}
  const url='https://play-lh.googleusercontent.com/example=w1200'
  assert.deepEqual(await saveImageVariant(null,'app',url,'screenshot',options),{image_url:'https://local.test/preview',original_url:url})
  assert.deepEqual(events,[[preview,'preview']])
  events.length=0
  assert.deepEqual(await saveImageVariant(null,'app',png,'icon',options),{image_url:'https://local.test/preview',original_url:'https://local.test/original'})
  assert.deepEqual(events,[[preview,'preview'],[png,'original']])
})
test('media preparation retains existing original URLs and ignores manual link proxying',async()=>{
  const kept='https://local.test/old.webp',original='https://local.test/old.jpg',selected='https://play-lh.googleusercontent.com/new=w1200'
  const draft={icon_url:'https://manual.test/icon.png',screenshots_text:[kept,selected,'https://manual.test/a.png'].join('\n'),saved_screenshot_originals:{[kept]:original},imported_media:[selected],manual_screenshots:[png]}
  const calls=[]
  const result=await prepareAppMedia(null,'app',draft,{save:async(_c,_a,input,kind)=>{calls.push([input,kind]);return {image_url:'https://local.test/'+calls.length,original_url:typeof input==='string'?input:'https://local.test/raw.png'}}})
  assert.deepEqual(calls,[[selected,'screenshot'],[png,'screenshot']])
  assert.equal(result.icon_url,draft.icon_url)
  assert.equal(result.screenshots[0].original_url,original)
  assert.equal(result.screenshots[2].image_url,'https://manual.test/a.png')
  assert.equal(imageWorkPending(draft),true)
  assert.equal(galleryWorkPending({manual_icon:png}),false)
  assert.equal(imageWorkPending({icon_url:draft.icon_url,imported_media:[selected]}),false)
})
test('media input is bounded and store image proxy rejects other hosts and credentials',async()=>{
  for(const url of ['https://play-lh.googleusercontent.com.evil.test/x','https://127.0.0.1/x','https://a@play-lh.googleusercontent.com/x','http://play-lh.googleusercontent.com/x','https://is1-ssl.mzstatic.com/not-image/x'])assert.equal(storeImageUrl(url),null)
  assert.ok(storeImageUrl('https://play-lh.googleusercontent.com/x=w1200'))
  assert.ok(storeImageUrl('https://is1-ssl.mzstatic.com/image/x.png'))
  assert.equal(validRaster(await png.arrayBuffer(),'image/png'),true)
  assert.equal(validRaster(await png.arrayBuffer(),'image/webp'),false)
  await assert.rejects(readMediaBody(png.stream(),10))
  const bytes=await readMediaBody(png.stream(),24)
  assert.equal(bytes.byteLength,24)
  const app='00000000-0000-4000-8000-000000000001'
  assert.equal(await mediaKey(app,bytes,'image/png'),await mediaKey(app,bytes,'image/png'))
})
