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
export function readGoogleApiKey() {
  return z.string().min(1).parse(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
}
const httpsEndpoint = z.string().url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash;
}, "Endpoint must use HTTPS without embedded credentials");

export function readNeonAuthEnv() {
  return z.object({
    NEON_AUTH_BASE_URL: httpsEndpoint,
    NEON_AUTH_COOKIE_SECRET: z.string().min(32),
  }).parse(process.env);
}
export function readNeonStorageEnv() {
  return z.object({
    AWS_ENDPOINT_URL_S3: httpsEndpoint,
    AWS_REGION: z.string().min(1),
    AWS_ACCESS_KEY_ID: z.string().min(1),
    AWS_SECRET_ACCESS_KEY: z.string().min(1),
  }).parse(process.env);
}
export function optionalNeonStorageEndpoint() {
  const result = httpsEndpoint.safeParse(process.env.AWS_ENDPOINT_URL_S3);
  return result.success ? result.data : undefined;
}

export function readDeveloperSubject() {
  const value = process.env.DEVELOPER_AUTH_SUBJECT;
  return value ? z.string().trim().min(1).parse(value) : undefined;
}

export function readOwnerInviteConfig() {
  if (process.env.OWNER_INVITE_PROVIDER_VERIFIED !== "true" || process.env.OWNER_INVITE_PROVIDER_ROLE_ACKNOWLEDGED !== "true") return null;
  const appUrl = httpsEndpoint.safeParse(process.env.APP_URL);
  if (!appUrl.success) return null;
  return { redirectTo: new URL("/reset-password", appUrl.data).href };
}
