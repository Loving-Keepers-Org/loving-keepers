import "server-only";
import { z } from "zod";

// Server-side environment, checked once at start-up so a missing key fails loudly.
// Later steps add their keys here as the features that use them are built.
const serverSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

export const serverEnv = serverSchema.parse(process.env);
