import { z } from "zod";

const databaseUrl = z.string().url().refine(
  (value) => /^postgres(?:ql)?:\/\//.test(value),
  "DATABASE_URL must be a PostgreSQL URL",
);
export function readDatabaseUrl() {
  return databaseUrl.parse(process.env.DATABASE_URL);
}


const midtransEnvSchema = z.object({
  MIDTRANS_ENV: z.enum(["sandbox", "production"]),
  MIDTRANS_SERVER_KEY: z.string().min(1),
  APP_URL: z.string().url(),
});
const qrisEnvSchema = midtransEnvSchema.extend({
  NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: z.string().min(1),
  QRIS_ENABLED: z.literal("true"),
  MIDTRANS_QRIS_ACTIVATED: z.literal("true"),
  MIDTRANS_CALLBACKS_CONFIRMED: z.literal("true"),
});
export const parseQrisEnv = (env: unknown) => {
  const result = qrisEnvSchema.safeParse(env);
  if (!result.success) return null;
  const url = new URL(result.data.APP_URL);
  if (url.protocol !== "https:" || url.username || url.password || ["localhost", "127.0.0.1"].includes(url.hostname)) return null;
  return result.data;
};
export function readMidtransEnv() {
  return midtransEnvSchema.parse(process.env);
}
export function readMidtransServerKey() {
  return z.string().min(1).parse(process.env.MIDTRANS_SERVER_KEY);
}
export function readSupabaseAdminEnv() {
  return z.object({
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  }).parse(process.env);
}
export function optionalSupabaseUrl() {
  const result = z.string().url().safeParse(process.env.NEXT_PUBLIC_SUPABASE_URL);
  return result.success ? result.data : undefined;
}

export function readGoogleApiKey() {
  return z.string().min(1).parse(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
}
export function readBootstrapOwnerEnv() {
  return z.object({
    BOOTSTRAP_OWNER_EMAIL: z.string().trim().email(),
    BOOTSTRAP_OWNER_PASSWORD: z.string().min(8),
    BOOTSTRAP_OWNER_NAME: z.string().trim().min(1),
  }).parse(process.env);
}
