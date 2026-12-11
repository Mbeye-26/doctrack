import { createClient } from '@supabase/supabase-js'

// The publishable key is meant to be public. Tables have row-level security on with
// no policies, so this key can only call the dt_* functions, never read a table.
const url = import.meta.env.VITE_SUPABASE_URL ?? 'https://wezbcwrhazoskkdrceix.supabase.co'
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_HPuMKlxkJsr4NfeBV8CB7w_xGpzoYaF'

export const supabase = createClient(url, key, { auth: { persistSession: false } })

/** Address printed in the cover-sheet QR code. Set VITE_APP_URL if the site moves. */
export const APP_URL: string =
  import.meta.env.VITE_APP_URL || window.location.origin + window.location.pathname
