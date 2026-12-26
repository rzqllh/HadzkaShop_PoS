"use client";

import { LoadError } from "@/components/ui/load-error";

export default function AdminError({ reset }: { reset: () => void }) {
  return <LoadError subject="Data toko" retry={reset} />;
}
