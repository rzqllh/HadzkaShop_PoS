import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { z } from "zod";

export const ownerDraftSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().min(1).max(120),
  shopName: z.string().trim().min(1).max(120),
});

type DeveloperActor = { id: string; role: string };
function assertDeveloper(actor: DeveloperActor) {
  if (actor.role !== "DEVELOPER" || !actor.id) throw new Error("Akses developer diperlukan.");
}
export async function listOwnerDrafts(db: PrismaClient, actor: DeveloperActor) {
  assertDeveloper(actor);
  return db.ownerInvitationDraft.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
}
export async function prepareOwnerDraft(db: PrismaClient, actor: DeveloperActor, input: unknown) {
  assertDeveloper(actor);
  const parsed = ownerDraftSchema.parse(input);
  const existingUser = await db.user.findUnique({ where: { email: parsed.email }, select: { id: true } });
  if (existingUser) throw new Error("Email sudah terhubung dengan akun toko.");
  return db.ownerInvitationDraft.create({ data: { ...parsed, createdBy: actor.id } });
}
export async function cancelOwnerDraft(db: PrismaClient, actor: DeveloperActor, id: string) {
  assertDeveloper(actor);
  const result = await db.ownerInvitationDraft.updateMany({
    where: { id: z.string().uuid().parse(id), cancelledAt: null, state: "DRAFT" },
    data: { cancelledAt: new Date(), cancelledBy: actor.id, state: "CANCELLED" },
  });
  if (!result.count) throw new Error("Draft aktif tidak ditemukan.");
}

export async function listOwnerAccounts(db: PrismaClient, actor: DeveloperActor) {
  assertDeveloper(actor);
  return db.user.findMany({
    where: { role: "OWNER" },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, isActive: true, shop: { select: { name: true } } },
    take: 100,
  });
}

export async function revokeOwnerAccess(db: PrismaClient, actor: DeveloperActor, ownerId: string) {
  assertDeveloper(actor);
  const id = z.string().uuid().parse(ownerId);
  return db.$transaction(async (tx) => {
    const target = await tx.user.findFirst({ where: { id, role: "OWNER", isActive: true }, select: { shopId: true } });
    if (!target) throw new Error("Owner aktif tidak ditemukan.");
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Shop" WHERE "id" = ${target.shopId} FOR UPDATE`);
    const alternatives = await tx.user.findMany({
      where: { shopId: target.shopId, role: "OWNER", isActive: true, id: { not: id }, authUserId: { not: null } },
      select: { authUserId: true },
    });
    const subjects = alternatives.flatMap(owner => owner.authUserId ? [owner.authUserId] : []);
    const pendingInvites = await tx.ownerInvitationDraft.findMany({
      where: { authUserId: { in: subjects }, firstOwnerLoginAt: null },
      select: { authUserId: true },
    });
    const pendingSubjects = new Set(pendingInvites.map(invite => invite.authUserId));
    if (!subjects.some(subject => !pendingSubjects.has(subject))) throw new Error("Owner terakhir tidak dapat dinonaktifkan.");
    const result = await tx.user.updateMany({ where: { id, shopId: target.shopId, role: "OWNER", isActive: true }, data: { isActive: false } });
    if (result.count !== 1) throw new Error("Owner aktif tidak ditemukan.");
    await tx.ownerAccessAudit.create({ data: { ownerUserId: id, shopId: target.shopId, actorId: actor.id, action: "ACCESS_REVOKED" } });
  });
}

export interface OwnerInviteGateway {
  createPasswordlessOwner(input: { email: string; name: string }): Promise<string>;
  removeUnlinkedUser(id: string): Promise<boolean>;
  requestPasswordSetup(email: string, redirectTo: string): Promise<void>;
}

// Verified provider setup is an explicit server-controlled prerequisite.
export async function requestOwnerInvite(db: PrismaClient, actor: DeveloperActor, id: string, config: { redirectTo: string } | null, gateway: OwnerInviteGateway) {
  assertDeveloper(actor);
  if (!config) throw new Error("Undangan belum aktif. Verifikasi penyedia diperlukan.");
  const draftId = z.string().uuid().parse(id);
  const draft = await db.ownerInvitationDraft.findUnique({ where: { id: draftId } });
  if (!draft || draft.cancelledAt) throw new Error("Draft aktif tidak ditemukan.");
  if (draft.firstOwnerLoginAt) throw new Error("Akun pemilik sudah digunakan.");
  if (!["DRAFT", "PROVISIONED", "REQUESTED"].includes(draft.state)) throw new Error("Status akun perlu diperiksa sebelum mencoba lagi.");
  let authUserId = draft.authUserId;
  if (draft.state === "DRAFT") {
    if (authUserId) throw new Error("Status akun perlu diperiksa sebelum mencoba lagi.");
    // Atomically claim the local draft before any external call.
    const claim = await db.ownerInvitationDraft.updateMany({ where: { id: draftId, state: "DRAFT", cancelledAt: null }, data: { state: "PROVISIONING" } });
    if (claim.count !== 1) throw new Error("Draft sedang diproses.");
    try {
      authUserId = await gateway.createPasswordlessOwner({ email: draft.email, name: draft.name });
    } catch {
      // An ambiguous provider failure can have created the account. Do not retry blindly.
      await db.ownerInvitationDraft.updateMany({ where: { id: draftId, state: "PROVISIONING" }, data: { state: "REVIEW_REQUIRED" } });
      throw new Error("Status akun perlu diperiksa sebelum mencoba lagi.");
    }
    try {
      if (!authUserId || authUserId === actor.id) throw new Error("Identitas owner tidak valid.");
      const recordedIdentity = await db.ownerInvitationDraft.updateMany({
        where: { id: draftId, state: "PROVISIONING", authUserId: null },
        data: { authUserId },
      });
      if (recordedIdentity.count !== 1) throw new Error("Identitas provider belum tercatat.");
      await db.$transaction(async tx => {
        const shops = await tx.shop.findMany({ select: { id: true, name: true }, take: 2 });
        if (shops.length > 1 || (shops[0] && shops[0].name !== draft.shopName)) throw new Error("Toko tidak cocok.");
        const shop = shops[0] ?? await tx.shop.create({ data: { name: draft.shopName, timeZone: "Asia/Jakarta" } });
        await tx.user.create({ data: { shopId: shop.id, email: draft.email, name: draft.name, role: "OWNER", authUserId } });
        await tx.ownerInvitationDraft.update({ where: { id: draftId }, data: { state: "PROVISIONED", authUserId } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch {
      // Never remove the authenticated developer account, even if provider returns an invalid identity.
      if (authUserId && authUserId !== actor.id) {
        try {
          const linkedOwner = await db.user.findUnique({ where: { authUserId }, select: { id: true } });
          const persisted = await db.ownerInvitationDraft.findUnique({ where: { id: draftId }, select: { state: true, authUserId: true } });
          if (linkedOwner || persisted?.state !== "PROVISIONING" || persisted.authUserId !== authUserId) throw new Error("Status perlu direkonsiliasi.");
          if (await gateway.removeUnlinkedUser(authUserId) !== true) throw new Error("Pembersihan akun belum terkonfirmasi.");
          await db.ownerInvitationDraft.updateMany({ where: { id: draftId, state: "PROVISIONING" }, data: { state: "DRAFT", authUserId: null } });
        } catch {
          await db.ownerInvitationDraft.updateMany({ where: { id: draftId, state: "PROVISIONING" }, data: { state: "REVIEW_REQUIRED" } });
        }
      } else {
        await db.ownerInvitationDraft.updateMany({ where: { id: draftId, state: "PROVISIONING" }, data: { state: "REVIEW_REQUIRED" } });
      }
      throw new Error("Aktivasi akun belum selesai.");
    }
  }
  if (!authUserId) throw new Error("Status akun perlu diperiksa sebelum mencoba lagi.");
  const linked = await db.user.findFirst({ where: { authUserId, email: draft.email, role: "OWNER", isActive: true }, select: { id: true } });
  if (!linked) throw new Error("Akun owner belum aktif.");
  const send = await db.ownerInvitationDraft.updateMany({
    where: { id: draftId, authUserId, cancelledAt: null, firstOwnerLoginAt: null, state: { in: ["PROVISIONED", "REQUESTED"] } },
    data: { state: "SENDING" },
  });
  if (send.count !== 1) throw new Error("Permintaan sedang diproses.");
  try {
    await gateway.requestPasswordSetup(draft.email, config.redirectTo);
  } catch {
    await db.ownerInvitationDraft.updateMany({ where: { id: draftId, state: "SENDING" }, data: { state: "PROVISIONED" } });
    throw new Error("Permintaan penyiapan password belum dapat dipastikan. Coba ulangi.");
  }
  const recorded = await db.ownerInvitationDraft.updateMany({ where: { id: draftId, state: "SENDING" }, data: { state: "REQUESTED", requestedAt: new Date(), requestedBy: actor.id } });
  if (recorded.count !== 1) throw new Error("Status permintaan perlu direkonsiliasi.");
}
