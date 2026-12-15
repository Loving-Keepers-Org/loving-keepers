import "server-only";
import { z } from "zod";

// Server-side environment, checked on first use so a missing key fails loudly where it is needed
// (and not while pages that don't need it are being built).
const serverSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

let cached: z.infer<typeof serverSchema> | null = null;

export function serverEnv() {
  cached ??= serverSchema.parse(process.env);
  return cached;
}
