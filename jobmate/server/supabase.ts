import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const adminKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !adminKey) {
  throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY) are required by the API server.');
}

export const supabaseAdmin = createClient(url, adminKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
});
