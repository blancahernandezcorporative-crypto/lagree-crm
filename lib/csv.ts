// Lector de CSV mínimo (RFC 4180): comas, comillas dobles y saltos de línea.
// Devuelve cada fila como objeto { columna: valor }. Una celda vacía llega como
// null: así se guarda "tal como llegó" (vacía), sin inventar nada.
export function parseCsv(text: string): Record<string, string | null>[] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) =>
    Object.fromEntries(header.map((h, j) => [h, r[j] === undefined || r[j] === "" ? null : r[j]]))
  );
}
