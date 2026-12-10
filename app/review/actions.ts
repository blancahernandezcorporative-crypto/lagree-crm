"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";

export async function mergePair(formData: FormData) {
  const a = Number(formData.get("a"));
  const b = Number(formData.get("b"));
  if (!a || !b) return;
  const { error } = await db().rpc("merge_contacts", { p_a: a, p_b: b });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function rejectPair(formData: FormData) {
  const id = Number(formData.get("review_id"));
  if (!id) return;
  const { error } = await db().rpc("reject_review", { p_review_id: id });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
