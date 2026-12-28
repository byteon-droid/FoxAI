
"use strict";

import { createClient } from
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL =
  "https://uezrxtvhwmjmrxyjxlea.supabase.co";

const SUPABASE_KEY =
  "sb_publishable_BBeToBzBYh19kFuvgi3iSw_rhBKalrr";

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);
