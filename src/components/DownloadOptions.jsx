import {Download,Globe,Smartphone,ExternalLink} from 'lucide-react'
import {downloadGroups} from '../features/downloadOptions.js'
import {PlatformPreferenceSelect} from './PlatformPreference.jsx'
import {safeExternalUrl,platformNames} from '../features/marketplaceHelpers.js'
export function DownloadOptions({app,preference,device,openDownload,onPlatformChange}){
  const {primary,others}=downloadGroups(app,preference,device)
  const legacy=!primary.length&&!others.length?(app.app_versions||[]).filter(v=>v.status==='published'&&safeExternalUrl(v.external_url)):[]
  const deviceFilter=preference==='auto'&&['android','ios'].includes(device)
  const renderGroup=group=><div className="download-platform" key={group.platform}>
    <div className="download-platform-title">{group.platform==='web'?<Globe size={20}/>:<Smartphone size={20}/>}<b>{group.platform==='ios'?'iPhone وiPad':platformNames[group.platform]}</b>{deviceFilter&&group.platform===device&&<span className="download-match">مناسب لجهازك</span>}</div>
    <div className="platform-links">{group.options.map((option,i)=><button key={option.source?.id||option.url||i} className={i===0?'primary':'secondary'} onClick={()=>openDownload(app,group.platform,option.source||null,option.url)}>{option.kind==='apk'?<Download size={16}/>:<ExternalLink size={16}/>} {option.label}{option.version?' · إصدار '+option.version:''}</button>)}</div>
    {group.options.filter(o=>o.source?.release_notes).map(o=><details className="release-notes" key={o.source.id}><summary>ملاحظات الإصدار{o.version?' '+o.version:''}</summary><p>{o.source.release_notes}</p></details>)}
  </div>
  return <section id="download-options" className="platform-downloads">
    <h2>خيارات التنزيل</h2>
    <PlatformPreferenceSelect compact preference={preference} device={device} onChange={onPlatformChange}/>
    {primary.map(renderGroup)}
    {!primary.length&&others.length>0&&<p className="notice">{deviceFilter?'هذا التطبيق غير متاح لجهازك حاليًا. يمكنك رؤية المنصات الأخرى أدناه.':'لا يوجد مصدر تنزيل للمنصة المحددة.'}</p>}
    {others.length>0&&<details className="other-platforms"><summary>منصات أخرى ({others.length})</summary>{others.map(renderGroup)}</details>}
    {legacy.length>0&&<div className="platform-links">{legacy.map(v=><a key={v.id} className="secondary" href={safeExternalUrl(v.external_url)} target="_blank" rel="noreferrer">مصدر تنزيل{v.version_name?' · '+v.version_name:''} ↗</a>)}</div>}
    {!primary.length&&!others.length&&!legacy.length&&<p className="notice">لا يوجد رابط تنزيل متاح حاليًا.</p>}
  </section>
}
