import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { fmtDate, fmtEur, fmtInt } from "@/lib/format";
import { fullName, SOURCE_LABEL, type ContactMetrics } from "@/lib/types";
import { ConsentBadge, StageBadge } from "@/components/Badges";

export const metadata = { title: "Ficha de contacto · Lagree CRM" };

const TYPE_LABEL: Record<string, string> = {
  class_attended: "Clase (asistió)",
  class_no_show: "Clase (no vino)",
  class_cancelled: "Clase (cancelada)",
  pack_purchase: "Compra de bono",
  cafe_purchase: "Cafetería",
  trial_request: "Pidió clase de prueba",
  trial_attended: "Fue a la clase de prueba",
};

const METHOD_LABEL: Record<string, string> = {
  p1_email: "P1 · mismo email",
  p2_phone: "P2 · mismo móvil",
  p3_phone_diff_email: "P3 · mismo móvil, otro email (marcado)",
  p4_new_pending_review: "P4 · creado, mismo email que otro (revisión)",
  p5_new_pending_review: "P5 · creado, mismo nombre que otro (revisión)",
  p6_new: "P6 · primera aparición (creó el contacto)",
};

// Cómo se ve cada fuente "tal cual llegó": tabla, clave y campos de identidad
const RAW = {
  bookings: { table: "source_bookings", key: "booking_id", cols: "booking_id,name,email,mobile" },
  packs: { table: "source_packs", key: "purchase_id", cols: "purchase_id,name,email,mobile,marketing_ok" },
  cafe: { table: "source_cafe", key: "ticket_id", cols: "ticket_id,mobile" },
  trial: { table: "source_trial", key: "request_id", cols: "request_id,name,email,mobile,instagram,marketing_ok" },
} as const;

type Link_ = { source_name: keyof typeof RAW; source_row_id: string; match_method: string; flagged: boolean; merged_from: number | null };
type Interaction = { interaction_id: number; occurred_at: string; type: string; amount_eur: number | null; source_name: string; source_row_id: string };
type PackStatus = { pack_id: number; pack_type: string; classes_included: number; classes_used: number; classes_remaining: number; price_eur: number; purchased_at: string; expires_at: string; is_active: boolean };
type Review = { review_id: number; contact_id_a: number; contact_id_b: number; reason: string; status: string };

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

async function ContactDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id: idRaw } = await params;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const supabase = db();

  const { data: c } = await supabase.from("v_contact_metrics").select("*").eq("contact_id", id).maybeSingle<ContactMetrics>();
  if (!c) {
    // Identificador "muerto" por una fusión: se resuelve al superviviente.
    const { data: dead } = await supabase.from("contact").select("merged_into").eq("contact_id", id).maybeSingle();
    if (dead?.merged_into) redirect(`/contacts/${dead.merged_into}?from=${id}`);
    notFound();
  }

  const [{ data: links }, { data: interactions, count: nInteractions }, { data: packs }, { data: reviews }] = await Promise.all([
    supabase.from("contact_source_link").select("source_name,source_row_id,match_method,flagged,merged_from").eq("contact_id", id),
    supabase.from("interaction").select("interaction_id,occurred_at,type,amount_eur,source_name,source_row_id", { count: "exact" })
      .eq("contact_id", id).order("occurred_at", { ascending: false }).limit(150),
    supabase.from("v_pack_status").select("*").eq("contact_id", id).order("purchased_at", { ascending: false }),
    supabase.from("review_queue").select("*").or(`contact_id_a.eq.${id},contact_id_b.eq.${id}`),
  ]);

  // Filas de origen tal como llegaron, agrupadas por la forma en que identificaban a la persona.
  const linkRows = (links ?? []) as Link_[];
  const groups = new Map<string, { source: string; identity: Record<string, string | null>; methods: Set<string>; n: number; flagged: boolean }>();
  for (const [source, cfg] of Object.entries(RAW) as [keyof typeof RAW, (typeof RAW)[keyof typeof RAW]][]) {
    const ids = linkRows.filter((l) => l.source_name === source).map((l) => l.source_row_id);
    for (let i = 0; i < ids.length; i += 150) {
      const { data: raw } = await supabase.from(cfg.table).select(cfg.cols).in(cfg.key, ids.slice(i, i + 150));
      for (const r of (raw ?? []) as unknown as Record<string, string | null>[]) {
        const { [cfg.key]: rowId, ...identity } = r;
        const link = linkRows.find((l) => l.source_name === source && l.source_row_id === rowId)!;
        const k = source + JSON.stringify(identity) + link.match_method;
        const g = groups.get(k) ?? { source, identity, methods: new Set<string>(), n: 0, flagged: false };
        g.methods.add(link.match_method);
        g.n += 1;
        g.flagged ||= link.flagged;
        groups.set(k, g);
      }
    }
  }
  const sourceGroups = [...groups.values()].sort((a, b) => a.source.localeCompare(b.source) || b.n - a.n);
  const pendingReviews = ((reviews ?? []) as Review[]).filter((r) => r.status === "pending");

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-semibold">{fullName(c)}</h1>
        <span className="font-mono text-sm text-neutral-500">contact_id {c.contact_id}</span>
        <StageBadge stage={c.lifecycle_stage} />
        <ConsentBadge canEmail={c.can_email} canWhatsapp={c.can_whatsapp} />
      </div>

      {pendingReviews.length > 0 && (
        <p className="mt-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Este contacto tiene {pendingReviews.length} posible(s) duplicado(s) pendiente(s) de revisión.{" "}
          <Link href="/review" className="underline">Ver cola de revisión</Link>
        </p>
      )}

      <section className="mt-6 grid gap-6 rounded border border-neutral-200 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Email (normalizado)">{c.email_norm ?? "—"}</Field>
        <Field label="Móvil (normalizado)">{c.phone_norm ?? "—"}</Field>
        <Field label="Instagram">{c.instagram ?? "—"}</Field>
        <Field label="Fuentes">{c.sources}</Field>
        <Field label="Consentimiento">
          {c.consent_email ? "Sí" : "No"}{c.consent_source ? ` · vía ${SOURCE_LABEL[c.consent_source] ?? c.consent_source}` : ""}
          {c.consent_date ? ` · ${fmtDate(c.consent_date)}` : ""}
        </Field>
        <Field label="Primera vez visto">{fmtDate(c.first_seen_at)} · {c.acquisition_source ? SOURCE_LABEL[c.acquisition_source] : "—"}</Field>
        <Field label="Última actividad">{fmtDate(c.last_interaction_at)}{c.days_since_last_interaction != null ? ` · hace ${fmtInt(c.days_since_last_interaction)} días` : ""}</Field>
        <Field label="Hora habitual de clase">{c.preferred_hour != null ? `${c.preferred_hour}:00` : "—"}</Field>
      </section>

      <h2 className="mt-8 text-lg font-semibold">Atributos calculados</h2>
      <p className="text-xs text-neutral-500">Calculados desde las interacciones; ninguno se escribe a mano.</p>
      <section className="mt-3 grid gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <Field label="Clases asistidas">{fmtInt(c.classes_attended)}</Field>
        <Field label="Clases últimos 30 días">{fmtInt(c.classes_last_30d)}</Field>
        <Field label="Visitas a la cafetería">{fmtInt(c.cafe_visits)}</Field>
        <Field label="Gasto en bonos">{fmtEur(c.spend_packs)}</Field>
        <Field label="Gasto en cafetería">{fmtEur(c.spend_cafe)}</Field>
        <Field label="Gasto total">{fmtEur(c.spend_total)}</Field>
      </section>

      {(packs ?? []).length > 0 && (
        <>
          <h2 className="mt-8 text-lg font-semibold">Bonos</h2>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-neutral-500"><tr><th className="py-2">Bono</th><th className="py-2">Comprado</th><th className="py-2">Caduca</th><th className="py-2 text-right">Usadas</th><th className="py-2 text-right">Quedan</th><th className="py-2 text-right">Precio</th><th className="py-2 text-right">Estado</th></tr></thead>
            <tbody>
              {(packs as PackStatus[]).map((p) => (
                <tr key={p.pack_id} className="border-t border-neutral-100">
                  <td className="py-2">{p.pack_type}</td><td className="py-2">{fmtDate(p.purchased_at)}</td><td className="py-2">{fmtDate(p.expires_at)}</td>
                  <td className="py-2 text-right tabular-nums">{p.classes_used}</td><td className="py-2 text-right tabular-nums">{p.classes_remaining}</td>
                  <td className="py-2 text-right tabular-nums">{fmtEur(p.price_eur)}</td>
                  <td className="py-2 text-right">{p.is_active ? <span className="text-emerald-700">En vigor</span> : <span className="text-neutral-500">Terminado</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2 className="mt-8 text-lg font-semibold">Filas de origen resueltas en esta persona</h2>
      <p className="text-xs text-neutral-500">
        Cómo la conocía cada sistema, tal cual llegó (sin limpiar), y qué pasada de la regla la unió a este contacto.
        {linkRows.length} filas en total.
      </p>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-neutral-500"><tr><th className="py-2 pr-3">Fuente</th><th className="py-2 pr-3">Cómo llegó</th><th className="py-2 pr-3">Regla</th><th className="py-2 text-right">Filas</th></tr></thead>
        <tbody>
          {sourceGroups.map((g, i) => (
            <tr key={i} className="border-t border-neutral-100 align-top">
              <td className="py-2 pr-3 whitespace-nowrap">{SOURCE_LABEL[g.source]}</td>
              <td className="py-2 pr-3 font-mono text-xs">
                {Object.entries(g.identity).map(([k, v]) => (
                  <div key={k}><span className="text-neutral-400">{k}:</span> {v === null ? <span className="text-neutral-400">(vacío)</span> : `"${v}"`}</div>
                ))}
              </td>
              <td className="py-2 pr-3 text-xs">{[...g.methods].map((m) => METHOD_LABEL[m] ?? m).join(", ")}{g.flagged && <span className="ml-1 text-amber-700">⚑</span>}</td>
              <td className="py-2 text-right tabular-nums">{g.n}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-8 text-lg font-semibold">Actividad (todas las fuentes)</h2>
      <p className="text-xs text-neutral-500">
        {fmtInt(nInteractions ?? 0)} interacciones{(nInteractions ?? 0) > 150 ? " · se muestran las 150 más recientes" : ""}.
      </p>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-neutral-500"><tr><th className="py-2 pr-3">Fecha</th><th className="py-2 pr-3">Qué</th><th className="py-2 pr-3">Fuente</th><th className="py-2 text-right">Importe</th></tr></thead>
        <tbody>
          {((interactions ?? []) as Interaction[]).map((i) => (
            <tr key={i.interaction_id} className="border-t border-neutral-100">
              <td className="py-1.5 pr-3 tabular-nums whitespace-nowrap">
                {new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Madrid" }).format(new Date(i.occurred_at))}
              </td>
              <td className="py-1.5 pr-3">{TYPE_LABEL[i.type] ?? i.type}</td>
              <td className="py-1.5 pr-3 text-xs text-neutral-600">{SOURCE_LABEL[i.source_name]} <span className="font-mono text-neutral-400">{i.source_row_id}</span></td>
              <td className="py-1.5 text-right tabular-nums">{i.amount_eur != null ? fmtEur(i.amount_eur) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

async function MergedNotice({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const { from } = await searchParams;
  if (typeof from !== "string") return null;
  return (
    <p className="mb-4 rounded border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
      El contacto {from} se fusionó con este. Su identificador sigue existiendo y apunta aquí, por eso el enlace antiguo sigue funcionando.
    </p>
  );
}

export default function ContactPage(props: PageProps<"/contacts/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <Link href="/contacts" className="text-sm text-neutral-500 hover:underline">← Contactos</Link>
      <div className="mt-4">
        <Suspense fallback={null}><MergedNotice searchParams={props.searchParams} /></Suspense>
        <Suspense fallback={<p className="text-sm text-neutral-500">Cargando…</p>}>
          <ContactDetail params={props.params} />
        </Suspense>
      </div>
    </main>
  );
}
