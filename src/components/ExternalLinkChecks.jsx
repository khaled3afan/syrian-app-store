import {useEffect,useRef,useState} from 'react'
import {externalLinkList,verifyExternalLink,linkCheckLabels} from '../features/externalLinks.js'
export function ExternalLinkChecks({client,config,rows}){
  const links=externalLinkList(config,rows)
  const signature=JSON.stringify(links)
  const [results,setResults]=useState({}),[busy,setBusy]=useState(false)
  const generation=useRef(0),lock=useRef(false)
  useEffect(()=>{setResults({});setBusy(false);lock.current=false;return()=>{generation.current++}},[signature])
  async function run(items){
    if(lock.current)return
    lock.current=true;setBusy(true)
    const request=++generation.current
    try{
      for(const link of items){
        if(request!==generation.current)return
        setResults(old=>({...old,[link.url]:{state:'pending'}}))
        const result=await verifyExternalLink(client,link.url)
        if(request!==generation.current)return
        setResults(old=>({...old,[link.url]:result}))
      }
    }finally{if(request===generation.current){lock.current=false;setBusy(false)}}
  }
  if(!links.length)return null
  return <details className="panel"><summary>التحقق من روابط التنزيل ({links.length})</summary>
    <p>يتحقق من استجابة الروابط المدعومة فقط، دون تنزيل APK أو فحصه. الروابط الأخرى تُراجع يدويًا.</p>
    <button type="button" className="secondary" disabled={busy} onClick={()=>run(links)}>{busy?'جارٍ التحقق...':'تحقق من الروابط'}</button>
    {links.map(link=>{const result=results[link.url];return <div className="review-row" key={link.url}><div><strong>{link.label}</strong><small dir="ltr">{new URL(link.url).hostname}</small><small role="status">{result?(result.state==='pending'?'جارٍ التحقق...':linkCheckLabels[result.state])+(result.status?' — HTTP '+result.status:''):'لم يُتحقق منه'}</small></div><div className="review-actions"><button type="button" disabled={busy} onClick={()=>run([link])}>تحقق</button><a href={link.url} target="_blank" rel="noopener noreferrer">فتح الرابط</a></div></div>})}
  </details>
}
