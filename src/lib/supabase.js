import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(
  url && key && !url.includes('YOUR_PROJECT_REF') && !key.includes('your_key')
)

// Explicitly persist sessions in this browser so a page refresh does not
// silently turn an authenticated user into a visitor.
export const supabase = isSupabaseConfigured
  ? createClient(url, key, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        storage: window.localStorage,
      }
    })
  : null

// The synthetic build substitutes a completely local adapter via Vite alias.
export const previewMode=false
export const setDemoRole=()=>{}
