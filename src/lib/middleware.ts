import { type NextRequest } from "next/server";
import { getNeonAuth } from "@/lib/neon-auth";

export function updateSession(request: NextRequest) {
  return getNeonAuth().middleware({
    loginUrl: "/login",
    publicRoutes: ["/login", "/forgot-password", "/reset-password", "/auth/callback"],
  })(request);
}
