"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { parseCsv } from "@/lib/csv";

// Each CSV in /data goes into its source table as it is. If a row already exists
// (same source identifier) it is ignored: loading twice duplicates nothing.
const SOURCES = [
  { file: "bookings.csv", table: "source_bookings", key: "booking_id" },
  { file: "packs.csv", table: "source_packs", key: "purchase_id" },
  { file: "cafe.csv", table: "source_cafe", key: "ticket_id" },
  { file: "trial.csv", table: "source_trial", key: "request_id" },
] as const;

export type LoadResult = { ok: boolean; lines: string[] };

type Step = { step: string; rows_processed: number };
const stepLines = (data: unknown) => (data as Step[]).map((r) => `${r.step}: ${r.rows_processed} rows`);

export async function loadSources(): Promise<LoadResult> {
  const lines: string[] = [];
  try {
    const supabase = db();
    for (const s of SOURCES) {
      const text = await readFile(path.join(process.cwd(), "data", s.file), "utf8");
      const rows = parseCsv(text);
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await supabase
          .from(s.table)
          .upsert(rows.slice(i, i + 500), { onConflict: s.key, ignoreDuplicates: true });
        if (error) throw new Error(`${s.table}: ${error.message}`);
      }
      const { count, error } = await supabase.from(s.table).select("*", { count: "exact", head: true });
      if (error) throw new Error(`${s.table}: ${error.message}`);
      lines.push(`${s.file}: ${rows.length} rows read → ${count} rows in ${s.table} (repeated rows are discarded)`);
    }
    revalidatePath("/", "layout");
    return { ok: true, lines };
  } catch (e) {
    return { ok: false, lines: [...lines, `Error: ${(e as Error).message}`] };
  }
}

export async function runResolution(): Promise<LoadResult> {
  try {
    const { data, error } = await db().rpc("resolve_identities");
    if (error) return { ok: false, lines: [`Error: ${error.message}`] };
    revalidatePath("/", "layout");
    return { ok: true, lines: stepLines(data) };
  } catch (e) {
    return { ok: false, lines: [`Error: ${(e as Error).message}`] };
  }
}

export async function rebuildAll(): Promise<LoadResult> {
  try {
    const { data, error } = await db().rpc("reset_crm");
    if (error) return { ok: false, lines: [`Error: ${error.message}`] };
    revalidatePath("/", "layout");
    return { ok: true, lines: ["Contacts, links, interactions and reviews deleted and recomputed from the sources:", ...stepLines(data)] };
  } catch (e) {
    return { ok: false, lines: [`Error: ${(e as Error).message}`] };
  }
}
