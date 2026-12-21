import {useState} from 'react'
import {releaseGroups} from '../features/releases.js'
import {platformNames} from '../features/marketplaceHelpers.js'

function ReleaseList({items}){
  const [expanded,setExpanded]=useState(false)
  return <><ol className="release-list">{items.slice(0,expanded?items.length:4).map(item=><li key={item.key}>
    <div className="release-row"><b>{item.version?<>إصدار <bdi>{item.version}</bdi></>:'تحديث التطبيق'}</b><span>{platformNames[item.platform]||'منصة غير محددة'}</span></div>
    {item.publishedAt&&<time dateTime={item.publishedAt}>{new Date(item.publishedAt).toLocaleDateString('ar',{year:'numeric',month:'long',day:'numeric'})}</time>}
    {item.notes.length>0&&<details className="release-notes"><summary>ملاحظات الإصدار</summary>{item.notes.map(note=><p key={note}>{note}</p>)}</details>}
  </li>)}</ol>{items.length>4&&<button className="secondary" onClick={()=>setExpanded(x=>!x)}>{expanded?'عرض أقل':'عرض الإصدارات الأخرى ('+(items.length-4)+')'}</button>}</>
}

export function ReleaseHistory({app,preference,device}){
  const {primary,others,unknown}=releaseGroups(app,preference,device)
  if(!primary.length&&!others.length&&!unknown.length)return null
  return <section className="release-history" aria-label="سجل الإصدارات المنشورة">
    <h3>سجل الإصدارات المنشورة</h3>
    <p className="release-caption">الإصدارات المسجلة في الدليل، وقد تختلف عن أحدث إصدار في المتجر الرسمي.</p>
    {primary.length>0&&<ReleaseList items={primary}/>}
    {others.length>0&&<details className="other-platforms"><summary>إصدارات المنصات الأخرى ({others.length})</summary><ReleaseList items={others}/></details>}
    {unknown.length>0&&<details className="other-platforms"><summary>إصدارات دون منصة محددة ({unknown.length})</summary><ReleaseList items={unknown}/></details>}
  </section>
}
