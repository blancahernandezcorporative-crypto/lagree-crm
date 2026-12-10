import { db } from "@/lib/db";
import { cleanCriteria, type Criteria } from "@/lib/segments";

// CSV del segmento con lo mínimo que necesita una campaña.
// El consentimiento lo aplica la base de datos: aquí no hay forma de saltárselo.
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const supabase = db();
    let criteria: Criteria;
    let name = "segmento";
    const s = url.searchParams.get("s");
    if (s) {
      const { data, error } = await supabase.from("segment").select("name,criteria").eq("segment_id", Number(s)).single();
      if (error) return new Response(`Segmento no encontrado: ${error.message}`, { status: 404 });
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
    const lines = ["contact_id,first_name,canal,email,movil"];
    for (const r of (data ?? []) as { contact_id: number; first_name: string | null; email_norm: string | null; phone_norm: string | null; can_email: boolean; can_whatsapp: boolean }[]) {
      // Un solo canal por persona y solo su dirección: email si se puede, si no WhatsApp.
      const useEmail = criteria.channel !== "whatsapp" && r.can_email;
      const useWa = !useEmail && criteria.channel !== "email" && r.can_whatsapp;
      lines.push([
        r.contact_id, r.first_name,
        useEmail ? "email" : "whatsapp",
        useEmail ? r.email_norm : "",
        useWa ? r.phone_norm : "",
      ].map(esc).join(","));
    }
    const file = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "segmento";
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
