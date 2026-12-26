import {boundedRequest} from '../features/requestTimeout.js'
const read=(query,ms)=>boundedRequest(signal=>query.abortSignal(signal),ms)
export function fetchCatalogRows(supabase) {
  return Promise.all([
      read(supabase.from('categories').select('id,name_ar,slug,icon,sort_order').eq('is_active',true).order('sort_order')),
      read(supabase.from('apps').select('id,name,slug,tagline,description,icon_url,website_url,privacy_policy_url,category_id,developer_id,listing_source,original_developer_name,platform,is_featured,created_at,category:categories!apps_category_id_fkey(id,name_ar,slug,icon),app_platforms(*)').eq('status','published').order('is_featured',{ascending:false}).order('created_at',{ascending:false})),
      read(supabase.from('developer_directory').select('id,full_name,organization_name,website_url,description')),
      read(supabase.from('promoted_apps').select('id,app_id,placement,sort_order,is_active,starts_at,ends_at').eq('is_active',true).order('sort_order'),5000),
      read(supabase.from('app_download_events').select('app_id'),5000),
      read(supabase.from('app_categories').select('app_id,category_id'))
    ])
}

export function fetchAdminRows(supabase) {
  return Promise.all([
      supabase.from('apps').select('id,name,slug,tagline,listing_source,original_developer_name,created_at,developer:developers(id,full_name,organization_name)').eq('status','pending').order('created_at'),
      supabase.from('developers').select('*').eq('status','pending').order('created_at'),
      supabase.from('app_download_sources').select('*,app:apps(name)').eq('status','pending').order('created_at'),
      supabase.from('app_change_requests').select('*,app:apps(name),developer:developers(id,full_name,organization_name)').eq('status','pending').order('created_at'),
      supabase.from('app_transfer_requests').select('*,app:apps(name,listing_source),developer:developers(id,full_name,organization_name)').eq('status','pending').order('created_at'),
      supabase.from('app_reports').select('*,app:apps(name)').in('status',['open','reviewing']).order('created_at'),
      supabase.from('app_versions').select('*,app:apps(name)').eq('status','pending').order('created_at'),
      supabase.from('apps').select('id,name,slug,status,listing_source,is_featured,created_at,updated_at,icon_url,category_id,original_developer_name,app_categories(category_id),developer:developers(full_name,organization_name)').order('created_at',{ascending:false}),
      supabase.from('categories').select('id,name_ar,slug,icon,sort_order,is_active').order('sort_order'),
      supabase.from('developers').select('*').order('created_at',{ascending:false}),
      supabase.from('profiles').select('id,full_name,role,created_at').order('created_at',{ascending:false}),
      supabase.from('tags').select('id,name,slug,is_active,created_at').order('name')
    ])
}

