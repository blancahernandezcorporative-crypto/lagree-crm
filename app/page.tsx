import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { fmtInt, fmtPct } from "@/lib/format";

type Quality = {
  contacts_total: number; with_usable_email: number; with_consent: number;
  naive_customers: number; duplicates_merged: number;
  source_rows_total: number; source_rows_unresolved: number;
  stale_24m: number; reachable_no_channel: number;
  pending_review: number; flagged_contacts: number;
};

function Card({ title, value, total, why, sql }: {
  title: string; value: number; total: number; why: string; sql: string;
}) {
  return (
    <div className="rounded border border-neutral-200 p-5">
      <p className="text-sm text-neutral-600">{title}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{fmtInt(value)}</p>
      <p className="text-sm text-neutral-500 tabular-nums">de {fmtInt(total)} · {fmtPct(value, total)}</p>
      <p className="mt-3 text-sm">{why}</p>
      <p className="mt-2 font-mono text-[11px] text-neutral-400">{sql}</p>
    </div>
  );
}

const PASS_LABEL: Record<string, string> = {
  p1_email: "P1 · Mismo email (y móvil compatible) → fusionado",
  p2_phone: "P2 · Mismo móvil, sin email en conflicto → fusionado",
  p3_phone_diff_email: "P3 · Mismo móvil, emails distintos → fusionado y marcado",
  p4_new_pending_review: "P4 · Mismo email, móvil distinto → NO fusionado, a revisión",
  p5_new_pending_review: "P5 · Solo coincide el nombre → NO fusionado, a revisión",
  p6_new: "P6 · Nada coincide → contacto nuevo",
};

async function QualityPanel() {
  await connection(); // datos en vivo: se leen en cada visita, no al compilar
  let supabase;
  try {
    supabase = db();
  } catch (e) {
    return <p className="text-sm text-red-700">{(e as Error).message}</p>;
  }
  const [{ data: q, error }, { data: passes }] = await Promise.all([
    supabase.from("v_data_quality").select("*").single<Quality>(),
    supabase.from("v_resolution_summary").select("*"),
  ]);
  if (error || !q) {
    return <p className="text-sm text-red-700">No se pudo leer la base de datos: {error?.message}</p>;
  }
  if (q.contacts_total === 0) {
    return <p className="text-sm text-neutral-600">Todavía no hay contactos. Ve a <a className="underline" href="/admin">Carga de datos</a>.</p>;
  }
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="Contactos con email utilizable" value={q.with_usable_email} total={q.contacts_total}
          why="Es el techo de cualquier campaña por email." sql="v_data_quality.with_usable_email" />
        <Card title="Contactos con consentimiento" value={q.with_consent} total={q.contacts_total}
          why="El techo legal: sin consentimiento no se envía nada." sql="v_data_quality.with_consent" />
        <Card title="Duplicados encontrados y unificados" value={q.duplicates_merged} total={q.naive_customers}
          why={`Sumando lo que cada sistema cree que son sus clientes salen ${fmtInt(q.naive_customers)}; en realidad son ${fmtInt(q.contacts_total)} personas.`}
          sql="naive_customers − contacts_total" />
        <Card title="Filas de origen sin resolver" value={q.source_rows_unresolved} total={q.source_rows_total}
          why="Tickets de café sin móvil (o con un móvil mal tecleado): compras que no se pueden atribuir a nadie."
          sql="filas source_* sin enlace en contact_source_link" />
        <Card title="Contactos sin actividad en 24 meses" value={q.stale_24m} total={q.contacts_total}
          why="Base caducada: candidatos a limpiar o a una última reactivación." sql="v_data_quality.stale_24m" />
        <Card title="Contactos sin ningún canal utilizable" value={q.reachable_no_channel} total={q.contacts_total}
          why="Se guardan pero no se puede contactar con ellos: sin email/móvil válido o sin consentimiento."
          sql="not can_email and not can_whatsapp" />
      </div>

      <h2 className="mt-10 text-lg font-semibold">Qué hizo la regla de identidad con cada fila</h2>
      <table className="mt-3 w-full text-sm">
        <thead className="text-left text-neutral-500">
          <tr><th className="py-2">Pasada</th><th className="py-2 text-right">Filas de origen</th><th className="py-2 text-right">Contactos</th></tr>
        </thead>
        <tbody>
          {(passes ?? []).map((p: { match_method: string; source_rows: number; contacts: number }) => (
            <tr key={p.match_method} className="border-t border-neutral-100">
              <td className="py-2">{PASS_LABEL[p.match_method] ?? p.match_method} <span className="font-mono text-[11px] text-neutral-400">{p.match_method}</span></td>
              <td className="py-2 text-right tabular-nums">{fmtInt(p.source_rows)}</td>
              <td className="py-2 text-right tabular-nums">{fmtInt(p.contacts)}</td>
            </tr>
          ))}
          <tr className="border-t border-neutral-100 text-neutral-500">
            <td className="py-2">Sin resolver (ningún identificador)</td>
            <td className="py-2 text-right tabular-nums">{fmtInt(q.source_rows_unresolved)}</td>
            <td className="py-2 text-right">—</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-sm text-neutral-600">
        Pendientes de revisión humana: {fmtInt(q.pending_review)} · Contactos fusionados con marca (mismo móvil, distinto email): {fmtInt(q.flagged_contacts)}
      </p>
    </>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Calidad de datos</h1>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        Estudio de Lagree con cafetería de especialidad. Clases (app de reservas), cafetería (caja) y
        clase de prueba (formulario) unificados en una sola ficha por persona. Cada número se calcula
        en vivo desde la base de datos.
      </p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-sm text-neutral-500">Cargando…</p>}>
          <QualityPanel />
        </Suspense>
      </div>
    </main>
  );
}
