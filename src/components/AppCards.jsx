import { initials } from '../features/marketplaceHelpers.js'

export function AppCard({app,compact=false,tile=false}) {
  return <a className={'app-card'+(compact?' compact-card':'')+(tile?' app-tile':'')} href={'#/app/'+encodeURIComponent(app.slug)}>
    <span className="app-icon">{app.icon_url?<img src={app.icon_url} alt=""/>:initials(app.name)}</span>
    <span className="app-info"><b>{app.name}</b><small>{app.tagline || app.categories?.[0]?.name_ar || app.category?.name_ar || 'تطبيق سوري'}</small></span>
    <span className="arrow">←</span>
  </a>
}

export function AppSection({id,title,subtitle,items,layout='grid',href='#/categories'}) {
  if (!items?.length) return null
  return <section id={id} className="section discovery-section">
    <div className="section-head"><div><small>{subtitle}</small><h2>{title}</h2></div><a href={href}>عرض الكل ←</a></div>
    <div className={layout==='shelf'?'app-shelf':layout==='tile'?'app-tile-grid':layout==='list'?'app-list':layout==='compact'?'app-compact-grid':'app-grid'}>{items.map(app=><AppCard key={app.id} app={app} compact={layout==='shelf'} tile={layout==='tile'}/>)}</div>
  </section>
}

