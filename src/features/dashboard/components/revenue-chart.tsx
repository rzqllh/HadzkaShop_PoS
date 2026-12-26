"use client";

import { useState, type CSSProperties } from "react";
import { formatIDR } from "@/lib/utils";
import { revenueSeries } from "../revenue";

export type RevenueDay = { date: Date; label: string; revenue: number | null };

const shortDay = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

export function RevenueChart({ days }: { days: RevenueDay[] }) {
  const { peak, total, heights } = revenueSeries(days.map(d => d.revenue));
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const chosen = days.findIndex(day => day.date.toISOString() === pickedDate);
  const active = chosen === -1 ? peak : chosen;
  const selected = active !== null ? days[active] : null;
  const range = total !== null ? shortDay.format(days[0].date) + " – " + shortDay.format(days[6].date) : null;

  return (
    <figure className="overview-panel weekly">
      <figcaption>
        <div>
          <h2>Penjualan 7 hari</h2>
          {range && <><p className="weekly-mobile-total">{range} · Total <strong>{formatIDR(total!)}</strong></p><div className="weekly-desktop-total"><p>{range} · Total penjualan</p><strong>{formatIDR(total!)}</strong></div></>}
        </div>
        {selected && selected.revenue !== null && (
          <p aria-live="polite" aria-atomic="true" className="weekly-selection">
            {active === peak && <span>Tertinggi · </span>}
            {shortDay.format(selected.date)}
            <strong>{formatIDR(selected.revenue)}</strong>
          </p>
        )}
      </figcaption>
      {total === null ? (
        <p className="list-empty" role="status">Data penjualan tujuh hari belum lengkap.</p>
      ) : total === 0 ? (
        <p className="list-empty">Belum ada transaksi selesai dalam tujuh hari ini.</p>
      ) : (
        <ol className="week-bars" aria-label="Penjualan per hari">
          {days.map((day, index) => {
            const id = day.date.toISOString();
            const exact = formatIDR(day.revenue!);
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={index === active}
                  aria-label={day.label + ", " + shortDay.format(day.date) + ", " + exact + (index === peak ? ", tertinggi" : "")}
                  onClick={() => setPickedDate(index === active ? null : id)}
                  style={{ "--value": heights[index] + "%" } as CSSProperties}
                  data-short={heights[index] < 30}
                >
                  <span className="week-track">
                    <span className="week-bar" />
                    <span className="week-number">
                      <span className="amount-compact">{compact.format(day.revenue!)}</span>
                      <span className="amount-full">{exact}</span>
                    </span>
                  </span>
                  <span className="week-day">{day.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </figure>
  );
}
