export async function boundedRequest(makeRequest,ms=12000){
  const controller=new AbortController()
  let timer
  try{
    return await Promise.race([
      Promise.resolve().then(()=>makeRequest(controller.signal)),
      new Promise(resolve=>{timer=setTimeout(()=>{resolve({data:null,error:{message:'انتهت مهلة الاتصال. تحقق من الإنترنت وحاول مجدداً.'}});controller.abort()},ms)})
    ])
  }catch{return {data:null,error:{message:'تعذر الاتصال بالخادم. حاول مجدداً.'}}}
  finally{clearTimeout(timer)}
}
