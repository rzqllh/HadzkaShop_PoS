import { z } from "zod";
const legacyListStatus = z.enum(["COMPLETED", "PENDING", "CANCELLED"]);
const exportStatus = z.enum(["CREATING_PAYMENT", "PENDING", "COMPLETED", "FAILED", "CANCELLED", "EXPIRED"]);
const filters = z.object({
  page: z.string().optional().catch(undefined),
  startDate: z.string().optional().catch(undefined),
  endDate: z.string().optional().catch(undefined),
  status: z.string().optional().catch(undefined),
});
export type TransactionFilters = z.input<typeof filters>;
export function parseListFilters(value: unknown) {
  const parsed = filters.parse(value);
  const page = Number.parseInt(parsed.page ?? "1");
  return { ...parsed, page: Number.isSafeInteger(page) && page > 0 && page < 85_899_346 ? page : 1,
    status: legacyListStatus.safeParse(parsed.status).data };
}
export function parseExportFilters(value: unknown) {
  const parsed = filters.parse(value);
  const status = parsed.status && parsed.status !== "ALL" ? exportStatus.parse(parsed.status) : undefined;
  return { ...parsed, status };
}

export function transactionBusinessDateRange(startDate?: string, endDate?: string) {
  function date(value?: string) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const parsed = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? parsed : undefined;
  }
  const gte = date(startDate), lte = date(endDate);
  return gte || lte ? { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) } : undefined;
}
