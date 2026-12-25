type ExportRow = {
  transactionNumber: string; createdAt: Date; cashier: { name: string }; paymentMethod: string; status: string;
  total: { toString(): string }; discountAmount: { toString(): string };
  subtotal: { toString(): string }; taxAmount: { toString(): string };
  items: Array<{ quantity: number }>;
};
function textCell(value: string) {
  // Spreadsheet applications may interpret text beginning with a formula marker as executable.
  const safe = /^[\s\uFEFF]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function formatTransactionCsv(txs: ExportRow[]) {
  const header = "Transaction ID,Date,Cashier,Method,Status,Total,Discount,Subtotal,Tax,Items Sold";
  const rows = txs.map(tx => [
    textCell(tx.transactionNumber), textCell(tx.createdAt.toISOString()), textCell(tx.cashier.name),
    textCell(tx.paymentMethod), textCell(tx.status), tx.total.toString(), tx.discountAmount.toString(),
    tx.subtotal.toString(), tx.taxAmount.toString(), String(tx.status === "COMPLETED" ? tx.items.reduce((sum, item) => sum + item.quantity, 0) : 0),
  ].join(","));
  return [header, ...rows].join("\r\n");
}
