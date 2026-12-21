import {Smartphone} from 'lucide-react'
import {preferenceLabel} from '../features/devicePlatform.js'
export function PlatformPreferenceSelect({preference='auto',device='all',onChange,compact=false}){
  return <label className={compact?'platform-preference compact':'platform-preference'}>
    <span>{compact&&<Smartphone size={17} aria-hidden="true"/>} المنصة</span>
    <select value={preference} onChange={e=>onChange(e.target.value)} aria-label="المنصة">
      <option value="auto">{preferenceLabel(device)}</option>
      <option value="all">جميع المنصات</option>
      <option value="android">Android فقط</option>
      <option value="ios">iPhone وiPad فقط</option>
      <option value="web">مواقع الويب فقط</option>
    </select>
  </label>
}
