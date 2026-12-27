import { createNeonAuth } from "@neon/auth/next/server";
import { readNeonAuthEnv } from "@/server/config/env";

export function getNeonAuth() {
  const env = readNeonAuthEnv();
  return createNeonAuth({
    baseUrl: env.NEON_AUTH_BASE_URL,
    cookies: { secret: env.NEON_AUTH_COOKIE_SECRET, sessionDataTtl: 30 },
    logLevel: "silent",
  });
}
