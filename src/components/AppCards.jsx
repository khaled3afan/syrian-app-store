import {QuickCard} from './QuickAppPreview.jsx'
import {Globe} from 'lucide-react'
import {isWebOnly} from '../features/homeLayout.js'
import { platformNames } from '../features/marketplaceHelpers.js'
import { allowedPlatforms } from '../features/devicePlatform.js'
import { appPlatforms } from '../features/catalog.js'
import { AppIcon } from './AppIcon.jsx'

export function AppCard({app,compact=false,tile=false,preference='all',device='all'}) {
  const webOnly=isWebOnly(app)
  return <QuickCard app={app}><a className={'app-card'+(webOnly?' website-card':'')+(compact?' compact-card':'')+(tile?' app-tile':'')} href={'#/app/'+encodeURIComponent(app.slug)}>
    <AppIcon key={app.icon_url||app.id} name={app.name} url={app.icon_url}/>
    <span className="app-info"><b>{app.name}</b><small>{app.tagline || app.categories?.[0]?.name_ar || app.category?.name_ar || (webOnly?'خدمة ويب سورية':'تطبيق سوري')}</small><span className="card-platforms">{webOnly?<span className="web-card-label"><Globe size={13}/> موقع ويب</span>:appPlatforms(app).filter(p=>!allowedPlatforms(preference,device)||allowedPlatforms(preference,device).includes(p)).map(p=><span key={p}>{platformNames[p]}</span>)}</span></span>
    <span className="arrow">←</span>
  </a></QuickCard>
}

export function AppSection({id,title,subtitle,items,layout='grid',href=null,preference='all',device='all'}) {
  if (!items?.length) return null
  return <section id={id} className="section discovery-section">
    <div className="section-head"><div><small>{subtitle}</small><h2>{title}</h2></div>{href&&<a href={href}>عرض الكل ←</a>}</div>
    <div className={layout==='shelf'?'app-shelf':layout==='tile'?'app-tile-grid':layout==='list'?'app-list':layout==='compact'?'app-compact-grid':'app-grid'}>{items.map(app=><AppCard key={app.id} app={app} compact={layout==='shelf'} tile={layout==='tile'} preference={preference} device={device}/>)}</div>
  </section>
}

