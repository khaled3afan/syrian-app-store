import {safeExternalUrl} from './marketplaceHelpers.js'

export const PREVIEW_COUNT=6

// Preserve the publisher's order and suppress duplicate or unsafe image URLs.
export function galleryImages(screenshots,failed=[]){
  const seen=new Set()
  return [...(screenshots||[])].sort((a,b)=>(a.sort_order??0)-(b.sort_order??0)).flatMap(s=>{
    const url=safeExternalUrl(s.image_url)
    if(!url||seen.has(url)||failed.includes(url))return []
    seen.add(url)
    return [{...s,url}]
  })
}

export function galleryStep(index,delta,length){
  return length>0?(index+delta+length)%length:-1
}

// In RTL, swiping right advances to the next screenshot. Ignore vertical scrolling.
export function gallerySwipe(start,end){
  if(!start||!end)return 0
  const dx=end.x-start.x,dy=end.y-start.y
  return Math.abs(dx)>=55&&Math.abs(dx)>Math.abs(dy)*1.4?(dx>0?1:-1):0
}
