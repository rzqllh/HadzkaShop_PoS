import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { readOwnerInviteConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import { listOwnerDrafts, listOwnerAccounts } from "@/server/modules/developer/developer.service";
import { OwnerDraftForm, CancelDraftButton, DeveloperSignOut, RevokeOwnerButton, SendOwnerInviteButton } from "./draft-form";

export default async function DeveloperPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.role !== "DEVELOPER") redirect("/");
  const inviteEnabled = Boolean(readOwnerInviteConfig());
  const labels: Record<string,string> = { DRAFT: "Draft — belum dikirim", CANCELLED: "Dibatalkan", PROVISIONING: "Pembuatan akun sedang diproses", PROVISIONED: "Akun disiapkan — pengiriman belum dikonfirmasi", SENDING: "Permintaan sedang diproses", REQUESTED: "Permintaan diterima penyedia — email belum dikonfirmasi", REVIEW_REQUIRED: "Perlu pemeriksaan developer" };
  const [drafts, owners] = await Promise.all([listOwnerDrafts(prisma, session.user), listOwnerAccounts(prisma, session.user)]);
  return <main className="mx-auto max-w-4xl px-4 py-8 space-y-6">
    <header className="flex justify-between gap-4 items-start">
      <div><p className="text-sm text-muted-foreground">Akses teknis</p><h1 className="text-2xl font-semibold">Pengelolaan akun</h1><p className="text-muted-foreground mt-1">Akun developer tidak memiliki akses operasional toko.</p></div>
      <DeveloperSignOut/>
    </header>
    <section className="space-y-3" aria-label="Akun pemilik">
      <h2 className="font-semibold text-lg">Akun pemilik</h2>
      {!owners.length && <p className="text-muted-foreground">Belum ada akun pemilik.</p>}
      <ul className="space-y-3">
        {owners.map(owner => <li key={owner.id} className="border rounded-lg p-4 space-y-2 break-words">
          <div className="flex justify-between gap-2 flex-wrap"><strong>{owner.name} · {owner.shop.name}</strong><span>{owner.isActive ? "Aktif" : "Nonaktif"}</span></div>
          <p>{owner.email}</p>
          {owner.isActive && <RevokeOwnerButton id={owner.id}/>}
        </li>)}
      </ul>
      <p className="text-sm text-muted-foreground">Penonaktifan menutup akses aplikasi, bukan menghapus akun autentikasi. Pemilik terakhir tidak dapat dinonaktifkan. Undangan yang belum digunakan tidak dihitung sebagai pengganti.</p>
    </section>
    <section className="border rounded-lg p-5 space-y-3" aria-labelledby="draft-title">
      <h2 id="draft-title" className="font-semibold text-lg">Siapkan akun pemilik toko</h2>
      <p className="text-sm text-muted-foreground">{inviteEnabled ? "Simpan draft terlebih dahulu, lalu konfirmasi undangan. Pemilik membuat password sendiri melalui tautan dari penyedia." : "Pengiriman belum aktif. Alur penyiapan password harus diuji pada cabang Neon terisolasi. Menyimpan draft tidak membuat akun atau mengirim email."}</p>
      <OwnerDraftForm/>
    </section>
    <section className="space-y-3" aria-labelledby="list-title">
      <h2 id="list-title" className="font-semibold text-lg">Riwayat draft</h2>
      {!drafts.length && <p className="text-sm text-muted-foreground">Belum ada draft.</p>}
      <ul className="space-y-3">
        {drafts.map(draft => <li key={draft.id} className="border rounded-lg p-4 space-y-2 break-words">
          <div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{draft.name} · {draft.shopName}</span><span className="text-sm text-muted-foreground">{draft.firstOwnerLoginAt ? "Pemilik telah masuk" : labels[draft.state] ?? "Status tidak diketahui"}</span></div>
          <p>{draft.email}</p>
          {draft.state === "DRAFT" && <CancelDraftButton id={draft.id}/>}
          {inviteEnabled && !draft.firstOwnerLoginAt && ["DRAFT", "PROVISIONED", "REQUESTED"].includes(draft.state) && <SendOwnerInviteButton id={draft.id} repeat={draft.state === "REQUESTED"}/>}
        </li>)}
      </ul>
    </section>
  </main>;
}
