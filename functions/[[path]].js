import {publicSeo} from '../cloudflare/public-seo.mjs'
export const onRequest=({request,env})=>publicSeo(request,env)
