"use client";
import { createAuthClient } from "@neon/auth/next";

export function createClient() {
  return createAuthClient();
}
