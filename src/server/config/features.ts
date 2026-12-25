import "server-only";
import { parseQrisEnv } from "./env";
const qrisConfig = parseQrisEnv(process.env);
export const qrisEnabled = qrisConfig !== null;
export const qrisClientKey = qrisConfig?.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY;
export const qrisSnapScript = qrisConfig?.MIDTRANS_ENV === "production"
  ? "https://app.midtrans.com/snap/snap.js"
  : "https://app.sandbox.midtrans.com/snap/snap.js";
export const qrisDisabledReason =
  "QRIS belum tersedia sampai keys, aktivasi merchant, dan callback HTTPS diverifikasi.";
