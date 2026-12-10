import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, fmtEur, fmtInt } from "@/lib/format";
import { fullName, STAGE_LABEL, type ContactMetrics } from "@/lib/types";
import { ConsentBadge, StageBadge } from "@/components/Badges";

export const metadata = { title: "Contactos · Lagree CRM" };

const PAGE_SIZE = 50;

type SP = Promise<{ [k: string]: string | string[] | undefined }>;

async function ContactList({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").replace(/[,()%*\\]/g, " ").trim();
  const stage = typeof sp.stage === "string" ? sp.stage : "";
  const page = Math.max(1, Number(sp.page) || 1);

  let query = db()
    .from("v_contact_metrics")
    .select("contact_id,first_name,last_name,email_norm,phone_norm,lifecycle_stage,can_email,can_whatsapp,last_interaction_at,spend_total,sources", { count: "exact" })
    .order("last_interaction_at", { ascending: false, nullsFirst: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const like = `"%${q.replace(/"/g, "")}%"`; // entre comillas para que admita espacios
    query = query.or(`first_name.ilike.${like},last_name.ilike.${like},email_norm.ilike.${like},phone_norm.ilike.${like}`);
  }
  if (stage) query = query.eq("lifecycle_stage", stage);

  const { data, count, error } = await query;
  if (error) return <p className="text-sm text-red-700">Error: {error.message}</p>;
  const rows = (data ?? []) as Partial<ContactMetrics>[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) => `/contacts?${new URLSearchParams({ ...(q && { q }), ...(stage && { stage }), page: String(p) })}`;

  return (
    <>
      <form className="flex flex-wrap gap-3 text-sm" action="/contacts">
        <input name="q" defaultValue={q} placeholder="Buscar por nombre, email o móvil"
          className="w-72 rounded border border-neutral-300 px-3 py-2" />
        <select name="stage" defaultValue={stage} className="rounded border border-neutral-300 px-3 py-2">
          <option value="">Todas las etapas</option>
          {Object.entries(STAGE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="rounded bg-neutral-900 px-4 py-2 text-white">Buscar</button>
      </form>

      <p className="mt-4 text-sm text-neutral-600">{fmtInt(total)} contactos</p>

      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-neutral-500">
            <tr>
              <th className="py-2 pr-3">ID</th><th className="py-2 pr-3">Nombre</th><th className="py-2 pr-3">Email</th>
              <th className="py-2 pr-3">Móvil</th><th className="py-2 pr-3">Etapa</th><th className="py-2 pr-3">Consentimiento</th>
              <th className="py-2 pr-3">Fuentes</th><th className="py-2 pr-3 text-right">Gasto total</th><th className="py-2 text-right">Última actividad</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.contact_id} className="border-t border-neutral-100 hover:bg-neutral-50">
                <td className="py-2 pr-3 font-mono text-xs text-neutral-500">{c.contact_id}</td>
                <td className="py-2 pr-3"><Link className="underline-offset-2 hover:underline" href={`/contacts/${c.contact_id}`}>{fullName(c as ContactMetrics)}</Link></td>
                <td className="py-2 pr-3 text-neutral-700">{c.email_norm ?? "—"}</td>
                <td className="py-2 pr-3 text-neutral-700">{c.phone_norm ?? "—"}</td>
                <td className="py-2 pr-3"><StageBadge stage={c.lifecycle_stage!} /></td>
                <td className="py-2 pr-3"><ConsentBadge canEmail={!!c.can_email} canWhatsapp={!!c.can_whatsapp} /></td>
                <td className="py-2 pr-3 text-xs text-neutral-600">{c.sources}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{fmtEur(c.spend_total)}</td>
                <td className="py-2 text-right tabular-nums">{fmtDate(c.last_interaction_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center gap-4 text-sm">
        {page > 1 ? <Link className="underline" href={href(page - 1)}>← Anterior</Link> : <span className="text-neutral-300">← Anterior</span>}
        <span className="text-neutral-600">Página {page} de {pages}</span>
        {page < pages ? <Link className="underline" href={href(page + 1)}>Siguiente →</Link> : <span className="text-neutral-300">Siguiente →</span>}
      </div>
    </>
  );
}

export default function ContactsPage(props: PageProps<"/contacts">) {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Contactos</h1>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        Una fila por persona, con el identificador que genera el CRM. El email y el móvil son atributos para
        encontrarla, no su identificador. Los contactos fusionados no aparecen: siguen existiendo y apuntan al superviviente.
      </p>
      <div className="mt-6">
        <Suspense fallback={<p className="text-sm text-neutral-500">Cargando…</p>}>
          <ContactList searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
