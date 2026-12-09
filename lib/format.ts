// Formato español: 1.234 · 12,3 % · 1.234,56 €
export const fmtInt = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("es-ES").format(n);

export const fmtPct = (part: number, total: number) =>
  total ? new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 }).format(part / total) : "—";

export const fmtEur = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);

export const fmtDate = (s: string | null | undefined) =>
  s ? new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Madrid" }).format(new Date(s)) : "—";
