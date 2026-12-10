import { db } from "@/lib/db";
import { cleanCriteria, type Criteria } from "@/lib/segments";

// Segment CSV with the minimum a campaign needs.
// Consent is applied by the database: there is no way to skip it here.
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const supabase = db();
    let criteria: Criteria;
    let name = "segment";
    const s = url.searchParams.get("s");
    if (s) {
      const { data, error } = await supabase.from("segment").select("name,criteria").eq("segment_id", Number(s)).single();
      if (error) return new Response(`Segment not found: ${error.message}`, { status: 404 });
      criteria = cleanCriteria(data.criteria);
      name = data.name;
    } else {
      criteria = cleanCriteria(JSON.parse(url.searchParams.get("c") ?? "{}"));
      name = url.searchParams.get("name") || name;
    }

    const { data, error } = await supabase.rpc("segment_members", { criteria })
      .select("contact_id,first_name,email_norm,phone_norm,can_email,can_whatsapp")
      .order("contact_id");
    if (error) return new Response(`Error: ${error.message}`, { status: 500 });

    const esc = (v: unknown) => {
      const t = v == null ? "" : String(v);
      return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const lines = ["contact_id,first_name,channel,email,mobile"];
    for (const r of (data ?? []) as { contact_id: number; first_name: string | null; email_norm: string | null; phone_norm: string | null; can_email: boolean; can_whatsapp: boolean }[]) {
      // One channel per person and only its address: email if possible, otherwise WhatsApp.
      const useEmail = criteria.channel !== "whatsapp" && r.can_email;
      const useWa = !useEmail && criteria.channel !== "email" && r.can_whatsapp;
      lines.push([
        r.contact_id, r.first_name,
        useEmail ? "email" : "whatsapp",
        useEmail ? r.email_norm : "",
        useWa ? r.phone_norm : "",
      ].map(esc).join(","));
    }
    const file = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "segment";
    return new Response(lines.join("\n") + "\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${file}.csv"`,
      },
    });
  } catch (e) {
    return new Response(`Error: ${(e as Error).message}`, { status: 500 });
  }
}
