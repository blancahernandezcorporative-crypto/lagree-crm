// British English formatting: 1,234 · 12.3% · €1,234.56 · 09/12/2026
export const fmtInt = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("en-GB").format(n);

export const fmtPct = (part: number, total: number) =>
  total ? new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 }).format(part / total) : "—";

export const fmtEur = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }).format(n);

export const fmtDate = (s: string | null | undefined) =>
  s ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Madrid" }).format(new Date(s)) : "—";

export const fmtDateTime = (s: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Madrid" }).format(new Date(s));
