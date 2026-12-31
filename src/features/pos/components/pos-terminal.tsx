"use client";

import { useState, useMemo, useCallback, useTransition, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { checkoutOutcome, posPreview } from "../checkout-state";
import { readRecovery, writeRecovery, clearRecovery, recoveryOutcome, isTerminalRecoveryFailure } from "../checkout-recovery";
import { MagnifyingGlass, ShoppingCart, Trash, Money, QrCode, WarningCircle, CheckCircle, ArrowRight, SquaresFour, List, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProductCard } from "./product-card";
import { isLowStock, matchesProduct } from "../catalog";
import { CartLineItem } from "./cart-line-item";
import type { CheckoutInput, CheckoutActionResult, RecoveryAttempt, RecoveryResult } from "@/types/checkout";

// ── Types ──────────────────────────────────────────────
type Category = { id: string; name: string };
type Product = {
  id: string;
  name: string;
  sku: string;
  price: number;
  costPrice: number | null;
  stock: number;
  lowStockThreshold: number | null;
  imageUrl: string | null;
  category: { id: string; name: string } | null;
};
type CartItem = { product: Product; qty: number };
type Shop = {
  name: string;
  taxRate: number;
  currency: string;
  lowStockThreshold: number;
};

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  loyaltyPoints: number;
};

type Props = {
  shop: Shop;
  products: Product[];
  categories: Category[];
  customers: Customer[];
  cashierName: string;
  cashierRole: string;
  qrisEnabled: boolean;
  qrisDisabledReason: string;
  submitTransactionAction: (input: CheckoutInput) => Promise<CheckoutActionResult>;
  recoverCheckoutAction: (input: RecoveryAttempt, scope: string) => Promise<RecoveryResult>;
  recoveryScope: string;
};

// ── Helpers ────────────────────────────────────────────
function formatIDR(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

type PaymentMethod = "CASH" | "QRIS";
type PendingPayment = {
  transactionId: string;
  status: string;
  snapToken?: string;
};

// ── POS Terminal ───────────────────────────────────────
export function POSTerminal({
  shop,
  products,
  categories,
  customers,
  cashierName,
  cashierRole,
  qrisEnabled,
  qrisDisabledReason,
  submitTransactionAction,
  recoverCheckoutAction,
  recoveryScope,
}: Props) {
  const router = useRouter();
  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);

  const lowStockCount = useMemo(() => {
    return products.filter(p => isLowStock(p, shop.lowStockThreshold ?? 0)).length;
  }, [products, shop.lowStockThreshold]);
  const [clearOpen, setClearOpen] = useState(false);
  const [catalogView, setCatalogView] = useState<"grid" | "list">("grid");
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [taxOverride, setTaxOverride] = useState<number | null>(null);
  const [shippingCost, setShippingCost] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashTendered, setCashTendered] = useState("");
  const [note, setNote] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("none");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const cartRef = useRef<HTMLElement>(null);
  const cartTriggerRef = useRef<HTMLButtonElement>(null);
  const attemptRef = useRef<CheckoutInput | null>(null);
  const submitLockRef = useRef(false);
  const openedSnapTokenRef = useRef<string | null>(null);
  const paymentSyncRef = useRef(false);
  const restoredPaymentRef = useRef(false);
  const recoveryCheckRef = useRef(false);
  const recheckAfterSubmitRef = useRef(false);
  const recoveryMountedRef = useRef(false);
  const recoveryAttemptRef = useRef<RecoveryAttempt | null>(null);
  const [recoveryState, setRecoveryState] = useState<"checking" | "idle" | "manual" | "missing" | "storage">("checking");
  const [recoveryReceipt, setRecoveryReceipt] = useState<string | null>(null);
  const [manualConfirm, setManualConfirm] = useState(false);

  // UI state
  const [searchQ, setSearchQ] = useState("");
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");
  const [showLowStock, setShowLowStock] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [txResult, setTxResult] = useState<{ success: boolean; message: string } | null>(null);
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(null);
  const [retryOnly, setRetryOnly] = useState(false);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const paymentPending = Boolean(pendingPayment && ["CREATING_PAYMENT", "PENDING"].includes(pendingPayment.status));
  const recoveryLocked = recoveryState !== "idle";
  const checkoutLocked = recoveryLocked || isPending || paymentPending || Boolean(txResult?.success) || retryOnly;

  // Keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        if (cart.length > 0 && !checkoutOpen && !checkoutLocked && !clearOpen) {
          setCheckoutOpen(true);
          if (window.matchMedia("(max-width: 1023px)").matches) setMobileCartOpen(true);
          requestAnimationFrame(() => cartRef.current?.focus({ preventScroll: true }));
        }
      } else if (e.key === "Escape") {
        if (checkoutOpen && !checkoutLocked && !clearOpen) {
          setCheckoutOpen(false);
        }
      } else if (!clearOpen && (e.key === "F3" || ((e.ctrlKey || e.metaKey) && e.key === "k"))) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cart.length, checkoutOpen, checkoutLocked, clearOpen]);


  // Derived values
  const defaultTaxRate = Number(shop.taxRate ?? 0);
  const taxRate = taxOverride ?? defaultTaxRate;

  const cashTenderedNum = Math.round(Math.max(0, Number(cashTendered) || 0));
  const preview = posPreview({
    lines: cart.map(item => ({ price: item.product.price, qty: item.qty })),
    discount: discountAmount, taxRate, shipping: shippingCost, cash: cashTenderedNum,
  });
  const { subtotal, taxAmount, total, changeDue } = preview;
  const cartQuantity = cart.reduce((count, line) => count + line.qty, 0);
  const filtered = Boolean(searchQ.trim() || activeCategoryId !== "all" || showLowStock);
  function clearFilters() {
    setSearchQ("");
    setActiveCategoryId("all");
    setShowLowStock(false);
  }
  function revealCart() {
    setMobileCartOpen(true);
    requestAnimationFrame(() => cartRef.current?.focus({ preventScroll: true }));
  }

  useEffect(() => {
    if (!mobileCartOpen || !window.matchMedia("(max-width: 1023px)").matches) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function keyboard(e: KeyboardEvent) {
      if (clearOpen) return;
      if (e.key === "Escape" && !checkoutLocked && !checkoutOpen) {
        setMobileCartOpen(false);
        requestAnimationFrame(() => cartTriggerRef.current?.focus());
      }
      if (e.key === "Tab") {
        const focusable = Array.from(cartRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],[tabindex='0']") ?? []).filter(el => el.getClientRects().length > 0);
        const first = focusable[0], last = focusable.at(-1);
        if (!first || !last) return;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === cartRef.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener("keydown", keyboard);
    return () => { document.body.style.overflow = original; document.removeEventListener("keydown", keyboard); };
  }, [mobileCartOpen, clearOpen, checkoutLocked, checkoutOpen]);

  // Filtered products
  const filteredProducts = useMemo(() => {
    return products.filter(product => matchesProduct(product, {
      category: activeCategoryId, lowOnly: showLowStock, threshold: shop.lowStockThreshold ?? 0, query: searchQ,
    }));
  }, [products, activeCategoryId, searchQ, showLowStock, shop.lowStockThreshold]);

  // Cart actions
  const addToCart = useCallback((product: Product) => {
    if (checkoutLocked || submitLockRef.current) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.qty >= product.stock) return prev; // Cannot exceed stock
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      if (product.stock < 1) return prev;
      return [...prev, { product, qty: 1 }];
    });
  }, [checkoutLocked]);

  const updateQty = useCallback((productId: string, qty: number) => {
    if (checkoutLocked || submitLockRef.current) return;
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
    } else {
      setCart((prev) => {
        return prev.map((i) => {
          if (i.product.id === productId) {
            const cappedQty = Math.min(qty, i.product.stock);
            return { ...i, qty: cappedQty };
          }
          return i;
        });
      });
    }
  }, [checkoutLocked]);

  const forgetRecovery = useCallback(() => {
    const expected = recoveryAttemptRef.current;
    try { if (expected && clearRecovery(window.sessionStorage, recoveryScope, expected)) { recoveryAttemptRef.current = null; return true; } } catch { /* storage may be blocked */ }
    setRecoveryState("storage");
    setMobileCartOpen(false);
    return false;
  }, [recoveryScope]);

  const clearCart = useCallback(() => {
    setCart([]);
    setClearOpen(false);
    setDiscountAmount(0);
    setTaxOverride(null);
    setShippingCost(0);
    setPaymentMethod("CASH");
    setCashTendered("");
    setNote("");
    setTxResult(null);
    setPendingPayment(null);
    setCheckoutOpen(false);
    setSelectedCustomerId("none");
    attemptRef.current = null;
    submitLockRef.current = false;
    setRetryOnly(false);
    openedSnapTokenRef.current = null;
    restoredPaymentRef.current = false;
  }, []);

  useEffect(() => {
    if (!txResult?.success) return;
    const timer = window.setTimeout(() => { if (forgetRecovery()) { setRecoveryState("idle"); clearCart(); router.refresh(); } }, 3000);
    return () => window.clearTimeout(timer);
  }, [txResult?.success, clearCart, forgetRecovery, router]);

  const syncPaymentStatus = useCallback(async (transactionId: string) => {
    if (paymentSyncRef.current) return;
    paymentSyncRef.current = true;
    setIsCheckingPayment(true);
    try { await fetch(`/api/transactions/${transactionId}/status`, { method: "POST" }); }
    catch { /* poll will retry status */ }
    finally { paymentSyncRef.current = false; setIsCheckingPayment(false); }
  }, []);

  const openSnap = useCallback(
    (payment: PendingPayment) => {
      if (
        restoredPaymentRef.current ||
        !["CREATING_PAYMENT", "PENDING"].includes(payment.status) ||
        !payment.snapToken ||
        !window.snap ||
        openedSnapTokenRef.current === payment.snapToken
      ) {
        return;
      }

      openedSnapTokenRef.current = payment.snapToken;
      const sync = () => void syncPaymentStatus(payment.transactionId);
      try {
        window.snap.pay(payment.snapToken, { onSuccess: sync, onPending: sync, onError: sync, onClose: sync });
      } catch { openedSnapTokenRef.current = null; }
    },
    [syncPaymentStatus],
  );

  useEffect(() => {
    if (
      !pendingPayment ||
      !["CREATING_PAYMENT", "PENDING"].includes(pendingPayment.status)
    ) {
      return;
    }

    openSnap(pendingPayment);
    let inFlight = false;
    const controller = new AbortController();
    const intervalId = window.setInterval(async () => {
      if (inFlight || controller.signal.aborted) return;
      inFlight = true;
      try {
        const response = await fetch(
          `/api/transactions/${pendingPayment.transactionId}/status`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok || controller.signal.aborted) return;

        const current = (await response.json()) as {
          status: string;
          snapToken?: string | null;
        };
        if (controller.signal.aborted) return;
        const nextPayment = {
          transactionId: pendingPayment.transactionId,
          status: current.status,
          snapToken: current.snapToken ?? pendingPayment.snapToken,
        };
        if (nextPayment.status !== pendingPayment.status || nextPayment.snapToken !== pendingPayment.snapToken) setPendingPayment(nextPayment);
        openSnap(nextPayment);

        if (current.status === "COMPLETED") {
          if (restoredPaymentRef.current) setRecoveryReceipt(pendingPayment.transactionId);
          setTxResult({
            success: true,
            message: "Pembayaran QRIS terverifikasi.",
          });
          setRetryOnly(false);
        } else if (
          ["FAILED", "CANCELLED", "EXPIRED", "REFUNDED"].includes(current.status)
        ) {
          if (forgetRecovery()) setRecoveryState("idle");
          attemptRef.current = null;
          setPaymentMethod("CASH");
          setRetryOnly(false);
          openedSnapTokenRef.current = null;
          setTxResult({
            success: false,
            message: "Pembayaran QRIS tidak selesai. Stok telah dikembalikan; periksa keranjang sebelum melanjutkan.",
          });
        }
      } catch {
        // Poll berikutnya menangani gangguan jaringan sementara.
      } finally { inFlight = false; }
    }, 3000);

    return () => { controller.abort(); window.clearInterval(intervalId); };
  }, [openSnap, pendingPayment, forgetRecovery]);

  // Reconcile an opaque attempt before enabling a new sale. Never replay a payment.
  const restoreCheckout = useCallback(async function restore() {
    if (!recoveryMountedRef.current || recoveryCheckRef.current) return;
    recoveryCheckRef.current = true;
    if (submitLockRef.current) recheckAfterSubmitRef.current = true;
    setRecoveryState("checking");
    setManualConfirm(false);
    setMobileCartOpen(false);
    try {
      const stored = readRecovery(window.sessionStorage, recoveryScope);
      if (stored.kind !== "found") {
        setRecoveryState(stored.kind === "empty" && !submitLockRef.current ? "idle" : stored.kind === "blocked" ? "storage" : "manual");
        return;
      }
      recoveryAttemptRef.current = stored.attempt;
      const result = await recoverCheckoutAction(stored.attempt, recoveryScope);
      if (!recoveryMountedRef.current) return;

      const submitInFlight = submitLockRef.current;
      const outcome = recoveryOutcome(result, submitInFlight);
      if (result.kind === "found" && outcome === "pending") {
        restoredPaymentRef.current = true;
        setPendingPayment({transactionId:result.transactionId,status:result.status});
        setPaymentMethod(stored.attempt.paymentMethod);
        setMobileCartOpen(true);
        setTxResult(null);
        setRetryOnly(false);
        setRecoveryState("idle");
      } else if (result.kind === "found" && outcome === "complete") {
        setPendingPayment(null);
        setRetryOnly(false);
        setRecoveryReceipt(result.transactionId);
        setTxResult({success:true,message:"Pembayaran sebelumnya terverifikasi."});
        setRecoveryState("idle");
      } else if (outcome === "failed") {
        if (forgetRecovery()) {
          clearCart();
          setTxResult({success:false,message:"Pembayaran sebelumnya tidak selesai."});
          setRecoveryState("idle");
          router.refresh();
        }
      } else {
        setRecoveryState(result.kind === "missing" && !submitInFlight ? "missing" : "manual");
      }
    } catch {
      setRecoveryState("manual");
    } finally {
      recoveryCheckRef.current = false;
      if (recheckAfterSubmitRef.current && !submitLockRef.current && recoveryMountedRef.current) {
        recheckAfterSubmitRef.current = false;
        void restore();
      }
    }
  }, [recoverCheckoutAction, recoveryScope, forgetRecovery, clearCart, router]);

  useEffect(() => {
    recoveryMountedRef.current = true;
    const timer = window.setTimeout(() => void restoreCheckout(), 0);
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      if (submitLockRef.current) recheckAfterSubmitRef.current = true;
      void restoreCheckout();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      recoveryMountedRef.current = false;
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [restoreCheckout]);

  async function finishManualReconciliation() {
    if (recoveryState !== "missing" || !manualConfirm || recoveryCheckRef.current || submitLockRef.current) return;
    recoveryCheckRef.current = true;
    setRecoveryState("checking");
    setManualConfirm(false);
    let recheck = false;
    try {
      const stored = readRecovery(window.sessionStorage, recoveryScope);
      if (stored.kind !== "found") { setRecoveryState("storage"); return; }
      recoveryAttemptRef.current = stored.attempt;
      const result = await recoverCheckoutAction(stored.attempt, recoveryScope);
      if (!recoveryMountedRef.current) return;
      if (result.kind === "found") { recheck = true; return; }
      if (result.kind !== "missing") { setRecoveryState("manual"); return; }
      if (!forgetRecovery()) return;
      clearCart();
      setRecoveryState("idle");
      router.refresh();
    } catch { setRecoveryState("manual"); }
    finally {
      recoveryCheckRef.current = false;
      if (recheck) void restoreCheckout();
    }
  }

  // Submit transaction
  function handleSubmit(method: PaymentMethod) {
    if (recoveryLocked || submitLockRef.current || isPending || paymentPending || txResult?.success || cart.length === 0) return;
    if (retryOnly && attemptRef.current?.paymentMethod !== method) return;
    if (!retryOnly && method === "CASH" && cashTenderedNum < total) return;
    submitLockRef.current = true;
    setPaymentMethod(method);
    const input: CheckoutInput = retryOnly && attemptRef.current ? attemptRef.current : {
      clientRequestId: crypto.randomUUID(),
      items: cart.map(i => ({ productId: i.product.id, quantity: i.qty })),
      discount: preview.discount > 0 ? { type: "FIXED", value: String(preview.discount) } : null,
      taxRateOverride: taxOverride === null ? null : String(preview.taxRate),
      shippingCost: String(preview.shipping),
      paymentMethod: method,
      amountPaid: method === "CASH" ? String(cashTenderedNum) : undefined,
      note,
      customerId: selectedCustomerId !== "none" ? selectedCustomerId : undefined,
    };
    try {
      if (!writeRecovery(window.sessionStorage, recoveryScope, input)) throw new Error("recovery storage unavailable");
    } catch {
      submitLockRef.current = false;
      setRecoveryState("storage");
      setMobileCartOpen(false);
      return;
    }
    recoveryAttemptRef.current = {clientRequestId:input.clientRequestId,paymentMethod:input.paymentMethod};
    setRecoveryReceipt(null);
    attemptRef.current = input;
    startTransition(async () => {
      try {
        const result = await submitTransactionAction(input);
        const outcome = checkoutOutcome(result);
        if (outcome === "pending") {
          const payment = { transactionId: result.transactionId!, status: result.status!, snapToken: result.snapToken };
          setTxResult(null);
          setRetryOnly(false);
          setPendingPayment(payment);
          openSnap(payment);
        } else if (outcome === "complete") {
          setRetryOnly(false);
          setTxResult({ success: true, message: result.message });
        } else if (outcome === "uncertain") {
          setRetryOnly(true);
          setTxResult({ success: false, message: "Status pembayaran belum diketahui. Jangan terima pembayaran lagi. Gunakan tombol coba lagi untuk memeriksa transaksi yang sama." });
        } else {
          if (!isTerminalRecoveryFailure(result.status)) {
            setRecoveryState("manual");
            setMobileCartOpen(false);
            setTxResult({success:false,message:result.message});
            return;
          }
          forgetRecovery();
          attemptRef.current = null;
          setPaymentMethod("CASH");
          openedSnapTokenRef.current = null;
          setRetryOnly(false);
          setPendingPayment(null);
          setTxResult({ success: false, message: result.message });
        }
      } catch {
        setRetryOnly(true);
        setTxResult({ success: false, message: "Status pembayaran belum diketahui. Jangan terima pembayaran lagi. Gunakan tombol coba lagi untuk memeriksa transaksi yang sama." });
      } finally {
        submitLockRef.current = false;
        if (recheckAfterSubmitRef.current && !recoveryCheckRef.current && recoveryMountedRef.current) {
          recheckAfterSubmitRef.current = false;
          void restoreCheckout();
        }
      }
    });
  }
  return (
    <div className="flex flex-col pos-workspace min-h-dvh" data-cart-open={mobileCartOpen}>

      {/* Header */}
      <header className="pos-header">
        <div className="pos-brand">
          <div className="min-w-0">
            <h1 className="page-title">Kasir</h1>
            <p className="text-xs text-muted-foreground truncate">{shop.name}</p>
          </div>
          <span className="text-sm text-muted-foreground hidden lg:inline truncate">
            {cashierName} · {cashierRole === "OWNER" ? "Pemilik" : "Kasir"}
          </span>
        </div>
        
        <div className="pos-search">
          <div className="relative w-full">
            <MagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={20} weight="duotone" />
            <Input
              ref={searchInputRef}
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Cari produk atau SKU"
              className="w-full pl-10 h-12 text-sm rounded-2xl bg-card border-border focus-visible:ring-primary transition-shadow"
              aria-label="Cari nama atau kode produk"
            />
          </div>
        </div>

        <div className="pos-header-actions">
          <Button variant={showLowStock ? "default" : "outline"} size="sm" className="pos-stock-filter" onClick={() => setShowLowStock(v => !v)} aria-pressed={showLowStock} aria-label={`Filter stok menipis (${lowStockCount} produk)`}>
            <WarningCircle size={20} weight="duotone" aria-hidden="true" />
            <span>Stok <span className="max-sm:hidden">menipis</span> {lowStockCount}</span>
          </Button>
          {cashierRole === "OWNER" && <Link href="/dashboard" className="register-link">Ringkasan toko</Link>}
        </div>
      </header>

      {recoveryState !== "idle" && (
        <section role="alert" className="mx-4 my-3 rounded-lg border border-border bg-card p-4">
          <p className="font-semibold">{recoveryState === "checking" ? "Memeriksa transaksi sebelumnya…" : "Transaksi sebelumnya perlu diperiksa"}</p>
          {recoveryState !== "checking" && <>
            <p className="mt-1 text-sm">Jangan terima pembayaran baru sebelum status sebelumnya dipastikan. Jika pemeriksaan tertahan, muat ulang halaman dan periksa kembali.</p>
            <Button className="mt-3" variant="outline" onClick={() => void restoreCheckout()}>Periksa lagi</Button>
            {recoveryState === "missing" && <>
              <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={manualConfirm} onChange={e=>setManualConfirm(e.target.checked)} />Saya sudah memeriksa riwayat dan uang yang diterima bersama penanggung jawab. Tidak ada pembayaran sebelumnya yang belum tercatat atau transaksi yang masih berjalan.</label>
              <Button className="mt-2" disabled={!manualConfirm} onClick={finishManualReconciliation}>Selesai rekonsiliasi</Button>
            </>}
          </>}
        </section>
      )}
      {recoveryReceipt && <div role="status" className="mx-4 my-3 text-sm">Pembayaran sebelumnya terverifikasi. <Link className="underline" href={`/receipt/${recoveryReceipt}`}>Lihat struk</Link></div>}
      {/* Two-panel body */}
      <div className="pos-layout">
        {/* ── LEFT: Product Panel ────────────────────── */}
        <div className="pos-catalog">
          {/* Category filter */}
          <div className="pos-category">

            {categories.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none" role="group" aria-label="Kategori produk">
                <Button
                  variant={activeCategoryId === "all" ? "default" : "secondary"}
                  aria-pressed={activeCategoryId === "all"}
                  className="rounded-full font-semibold"
                  onClick={() => setActiveCategoryId("all")}
                >
                  Semua
                </Button>
                {categories.map((cat) => (
                  <Button
                    key={cat.id}
                    variant={activeCategoryId === cat.id ? "default" : "secondary"}
                    aria-pressed={activeCategoryId === cat.id}
                    className="rounded-full font-semibold"
                    onClick={() => setActiveCategoryId(cat.id)}
                  >
                    {cat.name}
                  </Button>
                ))}
              </div>
            )}
          </div>

          {/* Product grid */}
          <div className="pos-caption">
            <div><h2>Katalog</h2><span role="status">{filteredProducts.length} produk</span></div>
            <div className="pos-view-toggle" role="group" aria-label="Tampilan katalog">
              <button type="button" aria-label="Tampilan grid" aria-pressed={catalogView === "grid"} onClick={() => setCatalogView("grid")}><SquaresFour size={21} /></button>
              <button type="button" aria-label="Tampilan daftar" aria-pressed={catalogView === "list"} onClick={() => setCatalogView("list")}><List size={21} /></button>
            </div>
          </div>
          <div className="pos-products">
            {filteredProducts.length === 0 ? (
              <div className="pos-empty">
                <MagnifyingGlass size={40} weight="duotone" aria-hidden="true" />
                <h3>{products.length ? "Tidak ada produk yang cocok" : "Katalog kosong"}</h3>
                <p>{products.length ? "Coba kata lain atau tampilkan semua produk." : "Tambahkan produk sebelum memulai penjualan."}</p>
                {filtered && <Button variant="outline" onClick={clearFilters}>Hapus filter</Button>}
                {!products.length && cashierRole === "OWNER" && <Link href="/products" className="register-link">Kelola produk</Link>}
              </div>
            ) : (
              <div className="pos-product-grid" data-view={catalogView}>
                {filteredProducts.map((p) => {
                  const inCart = cart.find((i) => i.product.id === p.id);
                  return (
                    <ProductCard
                      key={p.id}
                      product={p}
                      inCartQty={inCart?.qty}
                      lowStockThreshold={shop.lowStockThreshold ?? 0}
                      onAddToCart={addToCart}
                      disabled={checkoutLocked}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── RIGHT: Cart Panel ──────────────────────── */}
        {mobileCartOpen && <button type="button" className="pos-cart-backdrop" aria-label="Tutup keranjang" disabled={checkoutLocked} onClick={() => { setMobileCartOpen(false); requestAnimationFrame(() => cartTriggerRef.current?.focus()); }} />}
        <section id="keranjang" ref={cartRef} tabIndex={-1} aria-labelledby="cart-title" className="pos-cart" data-open={mobileCartOpen} role={mobileCartOpen ? "dialog" : undefined} aria-modal={mobileCartOpen || undefined}>
          {/* Success overlay */}
          {txResult?.success && (
            <div role="status" className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-card border-2 border-success rounded-lg m-2">
              <CheckCircle size={48} weight="fill" className="text-success mb-2" aria-hidden="true" />
              <p className="font-semibold text-success text-lg">Pembayaran berhasil</p>
              <p className="text-sm text-muted-foreground mt-1">Menyiapkan transaksi berikutnya…</p>
            </div>
          )}

          {/* Cart header */}
          <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border flex-shrink-0">
            <div className="flex items-center gap-2">
              <ShoppingCart size={24} weight="duotone" className="text-primary" />
              <div><h2 id="cart-title" className="font-bold text-xl">{checkoutOpen ? "Pembayaran" : "Keranjang"}</h2><p className="text-xs text-muted-foreground">{cartQuantity} barang</p></div>
            </div>
            <div className="flex items-center gap-2">
            {cart.length > 0 && !checkoutOpen && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setClearOpen(true)}
                disabled={checkoutLocked}
                aria-label="Kosongkan keranjang" className="flex items-center gap-2 font-semibold shadow-sm"
              >
                <Trash size={18} weight="duotone" />
                Kosongkan
              </Button>
            )}
            <button type="button" className="pos-cart-close" aria-label="Tutup keranjang" disabled={checkoutLocked} onClick={() => { setMobileCartOpen(false); requestAnimationFrame(() => cartTriggerRef.current?.focus()); }}><X size={21} /></button>
            </div>
          </div>

          <div className="pos-cart-lines" hidden={checkoutOpen}>
            {cart.length === 0 ? (
              <div className="pos-empty">
                <ShoppingCart size={40} weight="duotone" aria-hidden="true" />
                <h3>Keranjang kosong</h3>
                <p>Pilih produk untuk menambah barang ke transaksi.</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {cart.map((item) => (
                  <CartLineItem
                    key={item.product.id}
                    item={item}
                    onUpdateQty={updateQty}
                    disabled={checkoutLocked}
                  />
                ))}
              </div>
            )}
          </div>

            {/* Totals + Inputs */}
          <div className="pos-cart-totals space-y-4">
            {/* Totals summary */}
            <div className="space-y-3 text-base">
              <div className="flex justify-between text-muted-foreground">
                <span className="font-medium">Subtotal barang</span>
                <span className="font-price font-semibold">{formatIDR(subtotal)}</span>
              </div>
              
              {/* Discount Input */}
              <div className="flex items-center justify-between text-success gap-4 mt-2">
                <label htmlFor="discount" className="font-medium flex-shrink-0">Diskon (Rp)</label>
                <Input
                  id="discount"
                  disabled={checkoutLocked}
                  type="number"
                  min="0" max={subtotal}
                  value={preview.discount || ""}
                  onChange={(e) => setDiscountAmount(Math.min(subtotal, Math.max(0, Number(e.target.value) || 0)))}
                  placeholder="0"
                  className="w-32 text-right font-price font-bold bg-background shadow-sm"
                />
              </div>

              {/* Tax Input */}
              <div className="flex items-center justify-between text-muted-foreground gap-4 mt-2">
                <label htmlFor="taxOverride" className="font-medium flex-shrink-0">
                  Pajak (%)
                </label>
                <Input
                  id="taxOverride"
                  disabled={checkoutLocked}
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={taxOverride ?? defaultTaxRate}
                  onChange={(e) => setTaxOverride(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  className="w-24 text-right font-price font-bold bg-background shadow-sm"
                />
              </div>
              {taxRate > 0 && (
                <div className="flex justify-between text-muted-foreground pt-1">
                  <span className="text-sm">Jumlah pajak</span>
                  <span className="font-price font-medium">{formatIDR(taxAmount)}</span>
                </div>
              )}

              {/* Shipping Input */}
              <div className="flex items-center justify-between text-muted-foreground gap-4 mt-2">
                <label htmlFor="shipping" className="font-medium flex-shrink-0">Ongkir (Rp)</label>
                <Input
                  id="shipping"
                  disabled={checkoutLocked}
                  type="number"
                  min="0"
                  value={shippingCost || ""}
                  onChange={(e) => setShippingCost(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0"
                  className="w-32 text-right font-price font-bold bg-background shadow-sm"
                />
              </div>

              <div className="pos-total font-bold pt-4 border-t border-border mt-4">
                <span>Total bayar</span>
                <span className="font-price text-primary">{formatIDR(total)}</span>
              </div>
            </div>

            {/* Customer Selection */}
            {checkoutOpen && (
              <div className="pt-4 pb-2 border-b border-border">
                <label id="customer-label" className="text-sm font-semibold mb-2 block">Pelanggan (opsional)</label>
                <Select disabled={checkoutLocked} value={selectedCustomerId} onValueChange={(val) => setSelectedCustomerId(val || "none")}>
                  <SelectTrigger className="w-full h-11" aria-labelledby="customer-label">
                    <SelectValue>{selectedCustomerId === "none" ? "Tanpa pelanggan" : customers.find(customer => customer.id === selectedCustomerId)?.name ?? "Pilih pelanggan"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Tanpa pelanggan</SelectItem>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ""} - {c.loyaltyPoints} poin
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Cash tendered (only if CASH) */}
            {checkoutOpen && paymentMethod === "CASH" && (
              <div className="space-y-2 pt-4">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="cash" className="font-semibold text-sm flex-shrink-0">Uang diterima</label>
                  <Input
                    id="cash"
                    disabled={checkoutLocked}
                    type="number"
                    min={total}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    placeholder={formatIDR(total)}
                    className="flex-1 min-w-0 max-w-[200px] text-lg font-price font-bold text-right"
                    autoFocus
                  />
                </div>
                {cashTenderedNum >= total ? (
                  <div className="flex justify-between gap-2 text-base font-bold text-success pt-2" role="status">
                    <span>Kembalian</span>
                    <span className="font-price">{formatIDR(changeDue)}</span>
                  </div>
                ) : (
                  <p role="status" className="text-sm text-muted-foreground">
                    Kurang {formatIDR(total - cashTenderedNum)} untuk pembayaran tunai.
                  </p>
                )}
              </div>
            )}

            {txResult && !txResult.success && (
              <div role="alert" className="rounded-md px-4 py-3 text-sm font-medium bg-destructive/10 text-destructive border border-destructive/20 mt-4">
                {txResult.message}
              </div>
            )}
            {pendingPayment &&
              ["CREATING_PAYMENT", "PENDING"].includes(pendingPayment.status) && (
                <div
                  role="status"
                  className="rounded-md border border-primary/20 bg-primary/10 px-4 py-3 text-sm font-medium text-primary mt-4"
                >
                  Menunggu konfirmasi QRIS. Jangan minta pelanggan membayar lagi.
                  <Button type="button" variant="ghost" size="sm" className="mt-2 w-full" disabled={isCheckingPayment} onClick={() => { void syncPaymentStatus(pendingPayment.transactionId); }}>{isCheckingPayment?"Memeriksa…":"Periksa status"}</Button>
                </div>
              )}

            {/* Payment buttons */}
            <div className="pt-4">
              {!checkoutOpen ? (
                <Button
                  size="lg"
                  onClick={() => setCheckoutOpen(true)}
                  disabled={checkoutLocked || cart.length === 0}
                  className="w-full h-12 text-base font-bold shadow-sm transition-all hover:-translate-y-[1px] active:translate-y-[1px]"
                >
                  Lanjut ke pembayaran
                </Button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="lg"
                    onClick={() => handleSubmit("CASH")}
                    disabled={recoveryLocked || isPending || paymentPending || Boolean(txResult?.success) || cart.length === 0 || (retryOnly ? paymentMethod !== "CASH" : cashTenderedNum < total)}
                    className="h-auto min-h-12 whitespace-normal text-sm font-bold bg-success text-success-foreground hover:bg-success/90 shadow-sm transition-all hover:-translate-y-[1px] active:translate-y-[1px]"
                  >
                    <Money size={20} aria-hidden="true" className="max-sm:hidden" />
                    {isPending && paymentMethod === "CASH" ? "Memproses…" : retryOnly && paymentMethod === "CASH" ? "Coba lagi" : "Bayar tunai"}
                  </Button>
                  <Button
                    size="lg"
                    onClick={() => handleSubmit("QRIS")}
                    disabled={recoveryLocked || !qrisEnabled || isPending || paymentPending || Boolean(txResult?.success) || cart.length === 0 || (retryOnly && paymentMethod !== "QRIS")}
                    title={!qrisEnabled ? qrisDisabledReason : undefined}
                    className="h-auto min-h-12 whitespace-normal text-sm font-bold shadow-sm transition-all hover:-translate-y-[1px] active:translate-y-[1px]"
                  >
                    <QrCode size={20} aria-hidden="true" className="max-sm:hidden" />
                    {isPending && paymentMethod === "QRIS" ? "Memproses…" : retryOnly && paymentMethod === "QRIS" ? "Coba lagi QRIS" : "Bayar QRIS"}
                  </Button>
                </div>
              )}
              {checkoutOpen && !checkoutLocked && (
                <Button variant="ghost" className="w-full mt-2" onClick={() => setCheckoutOpen(false)}>Kembali ke keranjang</Button>
              )}
              {!qrisEnabled && checkoutOpen && (
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  {qrisDisabledReason}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
      <div className="pos-mobile-cart">
        <div aria-live="polite"><span>{cartQuantity} barang</span><strong>{formatIDR(total)}</strong></div>
        <Button ref={cartTriggerRef} onClick={revealCart} disabled={cartQuantity === 0 && !checkoutLocked}>Keranjang <ArrowRight size={18} aria-hidden="true" /></Button>
      </div>
      <Dialog open={clearOpen} onOpenChange={setClearOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kosongkan keranjang?</DialogTitle>
            <DialogDescription>Semua barang dan pengaturan transaksi ini akan dihapus. Belum ada pembayaran yang diproses.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearOpen(false)}>Kembali</Button>
            <Button variant="destructive" disabled={checkoutLocked} onClick={clearCart}>Kosongkan keranjang</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
