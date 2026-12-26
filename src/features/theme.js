const KEY='syrian-app-store-theme'
export function normalizeTheme(value){return ['auto','light','dark'].includes(value)?value:'auto'}
export function readTheme(storage){try{return normalizeTheme((storage??globalThis.localStorage)?.getItem(KEY))}catch{return 'auto'}}
export function saveTheme(value,storage){try{(storage??globalThis.localStorage)?.setItem(KEY,normalizeTheme(value))}catch{/* restricted storage */}}
export function resolveTheme(value,systemDark=false){const theme=normalizeTheme(value);return theme==='auto'?(systemDark?'dark':'light'):theme}
