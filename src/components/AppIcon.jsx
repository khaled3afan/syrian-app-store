import {useState} from 'react'
import {initials,safeExternalUrl} from '../features/marketplaceHelpers.js'

export function AppIcon({name,url,large=false}) {
  const [failed,setFailed]=useState(false)
  const src=safeExternalUrl(url)
  return <span className={'app-icon'+(large?' large':'')} aria-hidden="true">
    {src&&!failed?<img src={src} alt="" loading={large?'eager':'lazy'} decoding="async" onError={()=>setFailed(true)}/>:initials(name)}
  </span>
}
