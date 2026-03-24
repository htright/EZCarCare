// import { createClient } from '@supabase/supabase-js'

// const supabaseUrl = 'https://exdkfoxexzslkbtnhxcr.supabase.co'
// const supabaseAnonKey = 'sb_publishable_ZPgWbJQ_bQP-dRoaWCGHfA_PvzTJH9T'

// export const supabase = createClient(supabaseUrl, supabaseAnonKey)

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)