import { format, isValid, parseISO, subDays } from "date-fns";

export function changeFilter(
  current: Pick<URLSearchParams, "toString">,
  key: "page" | "startDate" | "endDate" | "status",
  value: string | null | undefined,
) {
  const params = new URLSearchParams(current.toString());
  if (value && value !== "ALL") params.set(key, value);
  else params.delete(key);
  if (key !== "page") params.set("page", "1");
  return params;
}

export function datePreset(days: 1 | 7 | 30, today = new Date()) {
  return {
    startDate: format(subDays(today, days - 1), "yyyy-MM-dd"),
    endDate: format(today, "yyyy-MM-dd"),
  };
}

export function filterDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = parseISO(value);
  return isValid(parsed) ? parsed : undefined;
}
