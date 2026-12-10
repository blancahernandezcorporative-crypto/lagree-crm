"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { cleanCriteria } from "@/lib/segments";

export type PreviewRow = {
  contact_id: number; first_name: string | null; last_name: string | null; lifecycle_stage: string;
  can_email: boolean; can_whatsapp: boolean; spend_total: number; last_interaction_at: string | null;
  active_pack_remaining: number | null;
};

export async function previewSegment(input: unknown): Promise<{ count: number; rows: PreviewRow[]; error?: string }> {
  try {
    const criteria = cleanCriteria(input);
    const supabase = db();
    const [{ data: count, error: e1 }, { data: rows, error: e2 }] = await Promise.all([
      supabase.rpc("segment_count", { criteria }),
      supabase.rpc("segment_members", { criteria })
        .select("contact_id,first_name,last_name,lifecycle_stage,can_email,can_whatsapp,spend_total,last_interaction_at,active_pack_remaining")
        .order("last_interaction_at", { ascending: false, nullsFirst: false })
        .limit(15),
    ]);
    if (e1 || e2) return { count: 0, rows: [], error: (e1 ?? e2)!.message };
    return { count: Number(count), rows: (rows ?? []) as PreviewRow[] };
  } catch (e) {
    return { count: 0, rows: [], error: (e as Error).message };
  }
}

export async function saveSegment(name: string, description: string, input: unknown): Promise<{ ok: boolean; id?: number; error?: string }> {
  try {
    const criteria = cleanCriteria(input);
    if (!name.trim()) return { ok: false, error: "Pon un nombre al segmento." };
    // Se guarda la REGLA, no las personas.
    const { data, error } = await db().from("segment")
      .insert({ name: name.trim().slice(0, 120), description: description.trim().slice(0, 500) || null, criteria })
      .select("segment_id").single();
    if (error) return { ok: false, error: error.message };
    revalidatePath("/segments");
    return { ok: true, id: data.segment_id };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
