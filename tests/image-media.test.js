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
