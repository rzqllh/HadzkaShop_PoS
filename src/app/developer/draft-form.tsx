"use client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { createOwnerDraftAction, cancelOwnerDraftAction, revokeOwnerAccessAction, requestOwnerInviteAction } from "./actions";
import { createClient } from "@/lib/client";

export function OwnerDraftForm() {
  const [state, action, pending] = useActionState(createOwnerDraftAction, { ok: false, message: "" });
  return <form action={action} className="space-y-3">
    <label className="block">Nama pemilik<input required name="name" maxLength={120} className="block w-full rounded-md border p-3 bg-background"/></label>
    <label className="block">Email pemilik<input required type="email" name="email" maxLength={254} className="block w-full rounded-md border p-3 bg-background"/></label>
    <label className="block">Nama toko<input required name="shopName" maxLength={120} className="block w-full rounded-md border p-3 bg-background"/></label>
    <button disabled={pending} className="rounded-md bg-primary text-primary-foreground px-4 py-3 font-medium" type="submit">{pending ? "Menyimpan…" : "Simpan draft"}</button>
    {state.message && <p role={state.ok ? "status" : "alert"}>{state.message}</p>}
  </form>;
}
export function CancelDraftButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(cancelOwnerDraftAction, { ok: false, message: "" });
  return <form action={action} className="space-y-2">
    <input type="hidden" name="id" value={id}/>
    <button className="border rounded-md px-3 py-2" disabled={pending}>{pending ? "Membatalkan…" : "Batalkan draft"}</button>
    {state.message && <p role={state.ok ? "status" : "alert"}>{state.message}</p>}
  </form>;
}
export function DeveloperSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    setPending(true); setError("");
    try {
      const result = await createClient().signOut();
      if (result.error) throw new Error("Gagal keluar.");
      router.replace("/login"); router.refresh();
    } catch {
      setError("Tidak dapat keluar. Coba lagi."); setPending(false);
    }
  }
  return <div><button disabled={pending} className="border rounded-md px-3 py-2" onClick={signOut}>{pending ? "Keluar…" : "Keluar"}</button>{error && <p role="alert" className="text-sm">{error}</p>}</div>;
}

export function RevokeOwnerButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(revokeOwnerAccessAction, { ok: false, message: "" });
  return <form action={action} className="space-y-2">
    <input type="hidden" name="id" value={id}/>
    <label className="flex gap-2 items-center text-sm"><input required type="checkbox" name="confirm"/>Nonaktifkan akses aplikasi pemilik ini.</label>
    <button className="border border-destructive text-destructive rounded-md px-3 py-2" disabled={pending}>{pending ? "Menonaktifkan…" : "Nonaktifkan akses"}</button>
    {state.message && <p role={state.ok ? "status" : "alert"}>{state.message}</p>}
  </form>;
}

export function SendOwnerInviteButton({ id, repeat }: { id: string; repeat: boolean }) {
  const [state, action, pending] = useActionState(requestOwnerInviteAction, { ok: false, message: "" });
  return <form action={action} className="space-y-2">
    <input type="hidden" name="id" value={id}/>
    <label className="flex gap-2 items-center text-sm"><input required type="checkbox" name="confirm"/>{repeat ? "Kirim ulang tautan penyiapan password." : "Siapkan akun dan kirim tautan penyiapan password."}</label>
    <button className="rounded-md px-3 py-2 bg-primary text-primary-foreground" disabled={pending}>{pending ? "Memproses…" : repeat ? "Kirim ulang" : "Kirim undangan"}</button>
    {state.message && <p role={state.ok ? "status" : "alert"}>{state.message}</p>}
  </form>;
}
