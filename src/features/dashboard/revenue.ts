export function revenueSeries(values: (number | null)[]) {
  const amounts = values.filter((n): n is number => n !== null && Number.isFinite(n) && n >= 0);
  if (amounts.length !== 7 || amounts.length !== values.length) {
    return { peak: null, total: null, heights: [] };
  }

  const max = Math.max(...amounts);
  return {
    peak: max > 0 ? amounts.lastIndexOf(max) : null,
    total: amounts.reduce((sum, n) => sum + n, 0),
    heights: amounts.map(n => max > 0 ? (n / max) * 100 : 0),
  };
}
