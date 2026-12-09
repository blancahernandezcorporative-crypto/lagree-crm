// Formato español: 1.234 · 12,3 % · 1.234,56 €
// useGrouping "always": en es-ES, Intl no separa los miles en números de 4 cifras (3262 → 3.262)
export const fmtInt = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("es-ES", { useGrouping: "always" }).format(n);

export const fmtPct = (part: number, total: number) =>
  total ? new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 }).format(part / total) : "—";

export const fmtEur = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", useGrouping: "always" }).format(n);

export const fmtDate = (s: string | null | undefined) =>
  s ? new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Madrid" }).format(new Date(s)) : "—";
