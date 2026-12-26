"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function PageTransition({ children }: { children: ReactNode }) {
  return <div key={usePathname()} className="page-entry">{children}</div>;
}
