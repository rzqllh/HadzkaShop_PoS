# Hadzka Neon migration

Goal: start a fresh PostgreSQL database on the owner-approved Neon Free project. Existing Supabase and all other projects remain unchanged. Preserve application transaction, inventory, roles and payment behavior, without a UI redesign.

1. Keep existing Prisma business schema and migrations; adapt only the authentication identity column if the managed provider requires a non-UUID ID. Validate with a fresh isolated PostgreSQL database and compare schema/migration integrity.
2. Keep app identity tied to the authenticated provider subject, never just an email; retain active-user, shop, owner and cashier authorization at application boundaries. Restrict sign-up/admin routes. Staff creation, email, password, role and disable operations must retain parity and fail closed. Do not export service credentials, weaken role checks, or change production account passwords.
3. Adapt owner-only product image upload to configured Neon object storage. Enforce existing MIME, size and shop-path checks. Test rejected cross-shop and external URLs. Keep the empty existing Supabase bucket untouched.
4. Run exact dependency-lock, Prisma generation, typecheck, lint, unit/integration and build. Production cutover follows only verified provider configuration and a signed-in owner smoke test. Vercel credentials must be entered via provider/owner secure UI; no secrets in chat or Git. Do not merge before all provider-specific integration evidence is available.
5. Rollback: keep previous production deployment and Supabase project unchanged. No deletion, billing changes, or provider credentials rotation.

## Cutover checklist (owner-controlled credentials)

- In the new Neon project verify Free plan, Singapore region, production branch, and public-read product-images bucket. No other project's settings are changed.
- Better Auth: disable email signups, keep email sign-in, permit only the established production origin, disable localhost on production, revoke existing sessions on password reset. Public app proxy exposes only sign-in, sign-out, session, recovery; all staff administration is app-owner guarded. Remove unused social providers only if expressly approved.
- Create the first owner account directly in Neon Auth Users, set role Admin there, and record its non-secret subject ID. The owner supplies their own password via the console, never via chat or source code.
- Configure new environment values securely in the target deployment project after the candidate is verified. Use a direct Neon PostgreSQL connection for migration; application may use the pooled URL. Configure branch-scoped storage read/write credentials and apply expiry/rotation policy. Use a unique randomly generated session cookie secret, minimum 32 characters. Do not expose any secret as NEXT_PUBLIC.
- Run `pnpm exec prisma migrate deploy` on the fresh database, then `pnpm bootstrap:owner` with BOOTSTRAP_OWNER_AUTH_ID, BOOTSTRAP_OWNER_EMAIL and BOOTSTRAP_OWNER_NAME. The script refuses nonempty unrelated app data. Run `pnpm storage:provision` to verify the existing configured bucket.
- Test signed-out access, owner versus cashier authorization, fresh owner login, staff lifecycle, reset, upload, and ordinary cash checkout on an isolated fixture branch; confirm no real transaction/payment changes. Verify app's production owner access after exact release.

Reference: [Neon Auth Next.js](https://neon.com/docs/auth/quick-start/nextjs-api-only), [Admin APIs](https://neon.com/docs/auth/guides/plugins/admin), [Neon storage](https://neon.com/docs/storage/overview), [Free plan limits](https://neon.com/docs/introduction/plans).
