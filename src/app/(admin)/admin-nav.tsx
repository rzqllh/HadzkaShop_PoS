"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { createClient } from "@/lib/client";
import { api } from "@/trpc/react";
import { StoreMark } from "@/components/store-mark";
import { AICopilot } from "@/features/ai-copilot";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ChartLineUp, Receipt, Package, ListDashes, Gear, Storefront,
  SignOut, Users, UserList, CaretDown, ClipboardText, Moon, Sun,
} from "@phosphor-icons/react";

const primary = [
  { href: "/dashboard", label: "Ringkasan", icon: ChartLineUp },
  { href: "/transactions", label: "Transaksi", icon: Receipt },
  { href: "/products", label: "Produk", icon: Package },
];
const secondary = [
  { href: "/stock-movements", label: "Mutasi stok", icon: ClipboardText },
  { href: "/categories", label: "Kategori", icon: ListDashes },
  { href: "/customers", label: "Pelanggan", icon: UserList },
  { href: "/users", label: "Pengguna", icon: Users },
  { href: "/settings", label: "Pengaturan", icon: Gear },
];

const subscribeToHydration = () => () => undefined;

export function AdminNav({ ownerName }: { ownerName: string | null }) {
  const pathname = usePathname();
  const { data: lowStockCount, isError } = api.products.getLowStockCount.useQuery(undefined, {
    refetchInterval: 30000,
  });
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const dark = mounted && resolvedTheme === "dark";
  const selected = secondary.find(({ href }) => href === pathname);
  const hasLowStock = !isError && lowStockCount !== undefined && lowStockCount > 0;

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  const current = [...primary, ...secondary].find(item => item.href === pathname);
  const initials = ownerName?.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "P";

  return (
    <>
    <header className="shop-bar">
      <div className="shop-bar-inner">
        <Link href="/dashboard" className="shop-brand">
          <StoreMark />Hadzka Shop
        </Link>
        <span className="desktop-page-label">{current?.label ?? "Toko"}</span>
        <nav aria-label="Navigasi toko" className="shop-nav">
          {primary.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
              <Icon size={18} aria-hidden="true" />
              {label}
              {href === "/products" && hasLowStock && (
                <span className="nav-stock">
                  <span className="sr-only">Stok menipis untuk </span>{lowStockCount}
                  <span className="sr-only"> produk</span>
                </span>
              )}
            </Link>
          ))}
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger data-selected={!!selected} aria-label="Menu toko">
              <span className="max-sm:hidden">{selected?.label ?? "Lainnya"}</span>
              <span className="sm:hidden">Menu</span>
              <CaretDown size={14} aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={10} className="shop-menu">
              {secondary.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} onClick={() => setOpen(false)}
                  aria-current={pathname === href ? "page" : undefined}>
                  <Icon size={19} aria-hidden="true" />{label}
                </Link>
              ))}
              <hr className="my-1" />
              <button type="button" onClick={() => setTheme(dark ? "light" : "dark")}>
                {dark ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
                {dark ? "Gunakan tema terang" : "Gunakan tema gelap"}
              </button>
              <button type="button" className="text-destructive" onClick={logout}>
                <SignOut size={19} aria-hidden="true" />Keluar
              </button>
            </PopoverContent>
          </Popover>
        </nav>
        <div className="shop-actions">
          <span className="desktop-user-avatar" aria-hidden="true">{initials}</span>
          <AICopilot />
          <Link href="/pos" className="register-link">
            <Storefront size={19} aria-hidden="true" />
            <span><span className="max-sm:hidden">Buka </span>kasir</span>
          </Link>
        </div>
      </div>
    </header>
    <aside className="desktop-sidebar">
      <div className="sidebar-content">
        <div className="sidebar-heading"><span>Ruang kerja</span><strong>Hadzka Shop</strong></div>
        <nav aria-label="Navigasi desktop" className="sidebar-nav">
          {primary.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
              <Icon size={19} aria-hidden="true" />{label}
              {href === "/products" && hasLowStock && <span className="sidebar-count" aria-label={`${lowStockCount} produk stok menipis`}>{lowStockCount}</span>}
            </Link>
          ))}
          <span className="sidebar-section-label">Kelola toko</span>
          {secondary.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}><Icon size={19} aria-hidden="true" />{label}</Link>
          ))}
        </nav>
      </div>
      <div className="sidebar-footer">
        <button type="button" onClick={() => setTheme(dark ? "light" : "dark")} className="sidebar-utility">
          {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          {dark ? "Tema terang" : "Tema gelap"}
        </button>
        <button type="button" className="sidebar-utility" onClick={logout}><SignOut size={18} aria-hidden="true" />Keluar</button>
        <div className="sidebar-profile"><span className="sidebar-avatar" aria-hidden="true">{initials}</span><div><small>Pemilik toko</small><strong>{ownerName?.trim() || "Pemilik"}</strong></div></div>
      </div>
    </aside>
    </>
  );
}
