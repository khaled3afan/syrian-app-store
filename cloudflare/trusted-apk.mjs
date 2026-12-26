// HMAC is internal attestation of an R2 operation, not a malware scan or APK fingerprint.
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
export async function apkProof(secret,purpose,actor,app,source,path,size,{now=Date.now(),nonce=crypto.randomUUID()}={}){
  if(typeof secret!=='string'||!/^[0-9a-f]{64}$/i.test(secret))throw Error('Worker publication secret is not configured')
  const expiry=Math.floor(now/1000)+60
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g),x=>parseInt(x,16)),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const payload=[purpose,actor,app,source,path,size,expiry,nonce].join('|')
  const mac=hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(payload)))
  return {p_expiry:expiry,p_nonce:nonce,p_mac:mac}
}
