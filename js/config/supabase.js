// Paste your two values from Supabase > Project Settings > API.
// The "anon / publishable" key is meant to be public. NEVER paste the service_role key here.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const SUPABASE_URL = "https://xnmlzoflwyasmmkkvogd.supabase.co";
const SUPABASE_KEY = "sb_publishable_59I63ENxS3LC95vdpGxSdA_6xrg9A9y";

export const configured = SUPABASE_URL.startsWith("https://");
export const supabase = configured
  ? createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;
