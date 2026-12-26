import {STORAGE_WARNING_BYTES} from './apkStorage.js'
export function storageUsageState(usage){
  if(!usage||!Number.isFinite(usage.bytes)||usage.bytes<0)return null
  const legacy=!Number.isFinite(usage.warningAt)||usage.warningAt<=0
  const threshold=legacy&&Number.isFinite(usage.limit)&&usage.limit>0?usage.limit:STORAGE_WARNING_BYTES
  return {bytes:usage.bytes,threshold,legacy,warn:!legacy&&usage.bytes>=threshold}
}
