"use server";

import { auth } from "@/auth";
import { prisma } from "@/server/db";
import { prepareOwnerDraft, cancelOwnerDraft, revokeOwnerAccess, requestOwnerInvite } from "@/server/modules/developer/developer.service";
import { revalidatePath } from "next/cache";
import { readOwnerInviteConfig } from "@/server/config/env";
import { createOwnerInviteGateway } from "@/lib/neon-auth-admin";

export type DraftResult = { message: string; ok: boolean };
export async function createOwnerDraftAction(_previous: DraftResult, input: FormData): Promise<DraftResult> {
  const session = await auth();
  if (session?.user.role !== "DEVELOPER") return { ok: false, message: "Akses developer diperlukan." };
  try {
    await prepareOwnerDraft(prisma, session.user, { email: input.get("email"), name: input.get("name"), shopName: input.get("shopName") });
    revalidatePath("/developer");
    return { ok: true, message: "Draft disimpan. Belum ada akun atau email yang dibuat." };
  } catch {
    return { ok: false, message: "Draft tidak dapat disimpan. Periksa input dan pastikan email belum terdaftar." };
  }
}
export async function cancelOwnerDraftAction(_previous: DraftResult, form: FormData): Promise<DraftResult> {
  const session = await auth();
  if (session?.user.role !== "DEVELOPER") return { ok: false, message: "Akses developer diperlukan." };
  const id = form.get("id");
  if (typeof id !== "string") return { ok: false, message: "Draft tidak valid." };
  try {
    await cancelOwnerDraft(prisma, session.user, id);
    revalidatePath("/developer");
    return { ok: true, message: "Draft dibatalkan." };
  } catch {
    return { ok: false, message: "Draft tidak dapat dibatalkan." };
  }
}

export async function revokeOwnerAccessAction(_previous: DraftResult, form: FormData): Promise<DraftResult> {
  const session = await auth();
  if (session?.user.role !== "DEVELOPER") return { ok: false, message: "Akses developer diperlukan." };
  const id = form.get("id");
  if (typeof id !== "string" || form.get("confirm") !== "on") return { ok: false, message: "Konfirmasi penonaktifan diperlukan." };
  try {
    await revokeOwnerAccess(prisma, session.user, id);
    revalidatePath("/developer");
    return { ok: true, message: "Akses aplikasi pemilik telah dinonaktifkan." };
  } catch (error) {
    return { ok: false, message: error instanceof Error && error.message === "Owner terakhir tidak dapat dinonaktifkan." ? error.message : "Akses tidak dapat dinonaktifkan." };
  }
}

export async function requestOwnerInviteAction(_previous: DraftResult, form: FormData): Promise<DraftResult> {
  const session = await auth();
  if (session?.user.role !== "DEVELOPER") return { ok: false, message: "Akses developer diperlukan." };
  const config = readOwnerInviteConfig();
  if (!config) return { ok: false, message: "Undangan belum aktif. Verifikasi penyedia diperlukan." };
  const id = form.get("id");
  if (typeof id !== "string" || form.get("confirm") !== "on") return { ok: false, message: "Konfirmasi pengiriman diperlukan." };
  try {
    await requestOwnerInvite(prisma, session.user, id, config, createOwnerInviteGateway());
    return { ok: true, message: "Penyedia menerima permintaan penyiapan password. Penerimaan email belum dikonfirmasi." };
  } catch {
    return { ok: false, message: "Permintaan belum selesai. Periksa status draft sebelum mencoba lagi." };
  } finally {
    revalidatePath("/developer");
  }
}
