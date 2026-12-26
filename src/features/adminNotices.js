import {boundedRequest} from './requestTimeout.js'
export const noticeLabels={app:'تطبيق بانتظار المراجعة',developer:'اعتماد مطور',source:'مصدر تنزيل جديد',version:'إصدار جديد',change:'طلب تعديل',transfer:'طلب نقل',report:'بلاغ يحتاج متابعة'}
export function noticeKeys(feed){return (feed?.items||[]).filter(x=>!x.is_read).map(x=>x.notice_key)}
export function newlyUnread(previous,feed){return previous===null?[]:noticeKeys(feed).filter(key=>!previous.has(key))}
export async function fetchNoticeFeed(client,seen=[]){
  if(!Array.isArray(seen)||seen.length>100)throw Error('اختيار غير صالح.')
  const {data,error}=await boundedRequest(signal=>client.rpc('admin_notice_feed',{p_seen:seen}).abortSignal(signal))
  if(error)throw Error(error.code==='PGRST202'?'تتطلب الإشعارات ترحيل الإصدار 2.0.':'تعذر تحديث الإشعارات.')
  if(!Array.isArray(data?.items)||!Number.isInteger(data.unread)||!Number.isInteger(data.total)||data.unread<0||data.total<data.unread)throw Error('تعذر قراءة الإشعارات.')
  return data
}
