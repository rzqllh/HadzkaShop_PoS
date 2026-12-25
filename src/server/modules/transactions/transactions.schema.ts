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
