import { z } from "zod";
import { getNeonAuth } from "@/lib/neon-auth";
import type { AuthAdminGateway } from "@/server/modules/users/service";

// The pinned SDK exposes these documented nested server methods through a
// dynamic proxy; its TypeScript admin property is currently unknown.
type NeonAdminApi = {
  createUser(input: { email: string; password?: string; name: string; role: "admin" | "user" }): Promise<unknown>;
  removeUser(input: { userId: string }): Promise<unknown>;
  updateUser(input: { userId: string; data: { email: string } }): Promise<unknown>;
  setUserPassword(input: { userId: string; newPassword: string }): Promise<unknown>;
  revokeUserSessions(input: { userId: string }): Promise<unknown>;
  banUser(input: { userId: string; banReason: string }): Promise<unknown>;
  setRole(input: { userId: string; role: "admin" | "user" }): Promise<unknown>;
};

function requireSuccess(result: unknown) {
  const parsed = z.object({ data: z.unknown().optional(), error: z.unknown().optional() }).safeParse(result);
  if (!parsed.success || parsed.data.error) throw new Error("Operasi autentikasi gagal.");
  return parsed.data.data;
}

export function createAuthAdminGateway(): AuthAdminGateway {
  const admin = getNeonAuth().admin as NeonAdminApi;
  return {
    async createUser(input) {
      const result = await admin.createUser({
        email: input.email, password: input.password, name: input.name,
        role: input.role === "OWNER" ? "admin" : "user",
      });
      const data = z.object({ user: z.object({ id: z.string().min(1) }) }).parse(requireSuccess(result));
      return { user: { id: data.user.id } };
    },
    async deleteUser(id) {
      requireSuccess(await admin.removeUser({ userId: id }));
    },
    async updateUserById(id, attributes) {
      if (attributes.email !== undefined) {
        requireSuccess(await admin.updateUser({ userId: id, data: { email: attributes.email } }));
      }
      if (attributes.password !== undefined) {
        requireSuccess(await admin.setUserPassword({ userId: id, newPassword: attributes.password }));
        requireSuccess(await admin.revokeUserSessions({ userId: id }));
      }
      if (attributes.banDuration !== undefined) {
        requireSuccess(await admin.banUser({ userId: id, banReason: "Akun dinonaktifkan" }));
        requireSuccess(await admin.revokeUserSessions({ userId: id }));
      }
    },
    async setRole(id, role) {
      requireSuccess(await admin.setRole({ userId: id, role: role === "OWNER" ? "admin" : "user" }));
    },
  };
}

export function assertOwnerCleanupResult(result: unknown): true {
  z.object({ success: z.literal(true) }).parse(requireSuccess(result));
  return true;
}

export function createOwnerInviteGateway() {
  const auth = getNeonAuth();
  const admin = auth.admin as NeonAdminApi;
  return {
    async createPasswordlessOwner(input: { email: string; name: string }) {
      const result = await admin.createUser({ email: input.email, name: input.name, role: "admin" });
      const data = z.object({ user: z.object({ id: z.string().min(1) }) }).parse(requireSuccess(result));
      return data.user.id;
    },
    async removeUnlinkedUser(id: string) {
      return assertOwnerCleanupResult(await admin.removeUser({ userId: id }));
    },
    async requestPasswordSetup(email: string, redirectTo: string) {
      z.object({ status: z.literal(true) }).parse(requireSuccess(await auth.requestPasswordReset({ email, redirectTo })));
    },
  };
}
