import test from 'node:test'
import assert from 'node:assert/strict'
import {parseStoreLink,parseGoogleMedia,parseAppleLookup,parseApplePage,getStoreMedia} from '../supabase/functions/import-store-media/media.mjs'
import {mergeMediaDraft,supportedStoreUrl} from '../src/features/mediaImport.js'

const google='https://play.google.com/store/apps/details?id=com.example.app&hl=ar&gl=SY'
const apple='https://apps.apple.com/tr/app/example/id1234'
const image=(id,suffix='=w100-h200')=>'https://play-lh.googleusercontent.com/'+id+suffix
const appleImage=(id,size='392x696bb.png')=>'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource/'+id+'/screen.png/'+size
test('store links are canonicalized and restrict all outbound requests to proper listing hosts',()=>{
  assert.equal(new URL(parseStoreLink(google).url).searchParams.get('hl'),'en_US')
  assert.equal(parseStoreLink(apple).country,'tr')
  assert.equal(supportedStoreUrl('https://apps.apple.com/us/app/id1234'),true)
  for(const input of ['https://play.google.com.evil.example/store/apps/details?id=com.example.app','https://user@play.google.com/store/apps/details?id=com.example.app','https://play.google.com/store/search?q=app','https://play.google.com:9999/store/apps/details?id=com.example.app','http://apps.apple.com/us/app/id1'])assert.throws(()=>parseStoreLink(input))
})
test('Google screenshots exclude app icons, rating images, other thumbnails and duplicate sizes',()=>{
  const html='<img src="'+image('icon')+'" alt="Icon image"><img alt="Content rating" src="'+image('rating')+'"><img alt="Screenshot 1 of 2" src="'+image('shot1')+'"><img alt="Screenshot 1 of 2" data-src="'+image('shot1','=w200')+'"><img alt="Screenshot 2 of 2" srcset="'+image('shot2')+' 2x"><img alt="Thumbnail image" src="'+image('other')+'"><img alt="Screenshot 3" src="https://evil.example/a.png">'
  const result=parseGoogleMedia(html)
  assert.equal(result.icon_url,image('icon','=w256'))
  assert.deepEqual(result.screenshots,[image('shot1','=w1200'),image('shot2','=w1200')])
  assert.equal(parseGoogleMedia('<meta property="og:image" content="'+image('icon')+'">').screenshots.length,0)
})
test('Apple lookup matches exact listing ID and filters wrong image hosts',()=>{
  const item={trackId:1234,artworkUrl512:appleImage('icon'),screenshotUrls:[appleImage('one'),appleImage('one','800x1200bb.png'),'https://evil.example/a.png'],ipadScreenshotUrls:[appleImage('two')]}
  const result=parseAppleLookup({results:[{...item,trackId:9999},item]},'1234')
  assert.equal(result.screenshots.length,2)
  assert.equal(parseAppleLookup({results:[item]},'9999').screenshots.length,0)
})
test('Apple fallback reads product-specific serialized screenshot assets when lookup has none',async()=>{
  const artwork={template:'https://is1-ssl.mzstatic.com/image/thumb/PurpleSource/one/screen.png/{w}x{h}{c}.{f}',width:1200,height:2400,crop:'bb'}
  const html='<script type="application/json" id="serialized-server-data">'+JSON.stringify({data:[{intent:{id:'1234'},data:{items:[{$kind:'ProductMediaItem',screenshot:artwork}]}}]})+'</script>'
  assert.equal(parseApplePage(html,'1234').screenshots[0],appleImage('one','720x1440bb.jpg'))
  assert.equal(parseApplePage(html,'123').screenshots.length,0)
  const calls=[]
  const media=await getStoreMedia(apple,async(url,options)=>{calls.push(url);assert.equal(options.redirect,'error');return new Response(url.includes('itunes.apple.com')?JSON.stringify({results:[{trackId:1234,artworkUrl512:appleImage('icon'),screenshotUrls:[]}]}):html)})
  assert.equal(calls.length,2);assert.equal(media.screenshots.length,1)
})
test('draft merge preserves old screenshots on partial response and only replaces on explicit choice',()=>{
  const draft={icon_url:image('old-icon'),screenshots_text:image('old')+'\n'+image('same')}
  const media={icon_url:image('icon'),screenshots:[image('same','=w1200'),image('new')]}
  assert.equal(mergeMediaDraft(draft,media).screenshots_text.split('\n').length,3)
  assert.equal(mergeMediaDraft(draft,media,true).screenshots_text.split('\n').length,2)
  assert.equal(mergeMediaDraft(draft,{icon_url:image('icon'),screenshots:[]},true).screenshots_text,draft.screenshots_text)
})

test('listing metadata uses only structured app fields and exact Apple ID',async()=>{
  const {parseGoogleMetadata,parseAppleMetadata}=await import('../supabase/functions/import-store-media/media.mjs')
  const html='<script type="application/ld+json">'+JSON.stringify({'@type':'SoftwareApplication',name:'Example',description:'One<br>Two &amp; three',author:{name:'Publisher'}})+'</script>'
  assert.deepEqual(parseGoogleMetadata(html),{name:'Example',description:'One\nTwo & three',original_developer_name:'Publisher'})
  assert.deepEqual(parseAppleMetadata({results:[{trackId:9,trackName:'Wrong'}]},'1'),{})
  assert.equal(parseAppleMetadata({results:[{trackId:1,trackName:'App',bundleId:'com.example.app',version:'2'}]},'1').package_id,'com.example.app')
})
test('selective metadata import never overwrites unselected or missing fields',async()=>{
  const {mergeStoreText}=await import('../src/features/mediaImport.js')
  const draft={name:'manual',description:'old',tagline:'short',original_developer_name:'dev'}
  assert.deepEqual(mergeStoreText(draft,{name:'import',description:'new',tagline:''},['description','tagline']),{...draft,description:'new'})
  assert.equal(draft.description,'old')
})
test('Google import prefers localized listing metadata while keeping English media',async()=>{
  const calls=[]
  const response=await getStoreMedia(google,async(url)=>{
    calls.push(url)
    const localized=new URL(url).searchParams.get('hl')==='ar'
    return new Response('<script type="application/ld+json">'+JSON.stringify({'@type':'SoftwareApplication',name:localized?'تطبيق':'App',description:localized?'':'Original description'})+'</script><img alt="Icon image" src="'+image('icon')+'">')
  })
  assert.equal(calls.length,2)
  assert.equal(response.metadata.name,'تطبيق')
  assert.equal(response.metadata.description,'Original description')
  assert.equal(response.icon_url,image('icon','=w256'))
})
