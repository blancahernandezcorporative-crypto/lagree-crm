import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { fmtDate, fmtEur, fmtInt } from "@/lib/format";
import { fullName, STAGE_LABEL, type ContactMetrics } from "@/lib/types";
import { mergePair, rejectPair } from "./actions";

export const metadata = { title: "Revisión de duplicados · Lagree CRM" };

type Review = { review_id: number; contact_id_a: number; contact_id_b: number; reason: string; status: string; created_at: string };

const REASON: Record<string, { title: string; hint: string }> = {
  p4_same_email_diff_phone: {
    title: "Mismo email, móviles distintos",
    hint: "Suele ser una pareja o una familia que comparte email. Si los nombres son distintos, casi seguro son dos personas.",
  },
  p5_same_name: {
    title: "Solo coincide el nombre",
    hint: "Puede ser la misma persona con otro email o dos personas que se llaman igual. Sin otro dato en común, la regla no se arriesga.",
  },
};

function Side({ c }: { c: ContactMetrics | undefined }) {
  if (!c) return <div className="text-sm text-neutral-400">(contacto no disponible)</div>;
  return (
    <div className="text-sm">
      <Link href={`/contacts/${c.contact_id}`} className="font-medium hover:underline">{fullName(c)}</Link>
      <span className="ml-2 font-mono text-xs text-neutral-500">#{c.contact_id}</span>
      <dl className="mt-2 grid grid-cols-[7rem_1fr] gap-x-2 gap-y-0.5 text-xs">
        <dt className="text-neutral-500">Email</dt><dd>{c.email_norm ?? "—"}</dd>
        <dt className="text-neutral-500">Móvil</dt><dd>{c.phone_norm ?? "—"}</dd>
        <dt className="text-neutral-500">Instagram</dt><dd>{c.instagram ?? "—"}</dd>
        <dt className="text-neutral-500">Etapa</dt><dd>{STAGE_LABEL[c.lifecycle_stage]}</dd>
        <dt className="text-neutral-500">Fuentes</dt><dd>{c.sources}</dd>
        <dt className="text-neutral-500">Visto por 1.ª vez</dt><dd>{fmtDate(c.first_seen_at)}</dd>
        <dt className="text-neutral-500">Clases · café</dt><dd>{fmtInt(c.classes_attended)} · {fmtInt(c.cafe_visits)}</dd>
        <dt className="text-neutral-500">Gasto</dt><dd>{fmtEur(c.spend_total)}</dd>
      </dl>
    </div>
  );
}

async function Queue() {
  await connection();
  const supabase = db();
  const { data: reviews, error } = await supabase.from("review_queue").select("*").order("status").order("review_id");
  if (error) return <p className="text-sm text-red-700">Error: {error.message}</p>;
  const all = (reviews ?? []) as Review[];
  const ids = [...new Set(all.flatMap((r) => [r.contact_id_a, r.contact_id_b]))];
  const { data: contacts } = ids.length
    ? await supabase.from("v_contact_metrics").select("*").in("contact_id", ids)
    : { data: [] };
  const byId = new Map(((contacts ?? []) as ContactMetrics[]).map((c) => [c.contact_id, c]));
  const pending = all.filter((r) => r.status === "pending");
  const done = all.filter((r) => r.status !== "pending");

  return (
    <>
      <p className="text-sm text-neutral-600">{fmtInt(pending.length)} pendientes · {fmtInt(done.length)} resueltos</p>
      <div className="mt-4 space-y-4">
        {pending.map((r) => (
          <section key={r.review_id} className="rounded border border-neutral-200 p-5">
            <p className="text-sm font-medium">{REASON[r.reason]?.title ?? r.reason} <span className="font-mono text-xs text-neutral-400">{r.reason}</span></p>
            <p className="mt-1 text-xs text-neutral-600">{REASON[r.reason]?.hint}</p>
            <div className="mt-4 grid gap-6 sm:grid-cols-2">
              <Side c={byId.get(r.contact_id_a)} />
              <Side c={byId.get(r.contact_id_b)} />
            </div>
            <div className="mt-4 flex gap-3">
              <form action={mergePair}>
                <input type="hidden" name="a" value={r.contact_id_a} /><input type="hidden" name="b" value={r.contact_id_b} />
                <button className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Es la misma persona: fusionar</button>
              </form>
              <form action={rejectPair}>
                <input type="hidden" name="review_id" value={r.review_id} />
                <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100">Son personas distintas</button>
              </form>
            </div>
          </section>
        ))}
      </div>

      {done.length > 0 && (
        <>
          <h2 className="mt-10 text-lg font-semibold">Resueltos</h2>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-neutral-500"><tr><th className="py-2">Motivo</th><th className="py-2">Contactos</th><th className="py-2">Decisión</th></tr></thead>
            <tbody>
              {done.map((r) => (
                <tr key={r.review_id} className="border-t border-neutral-100">
                  <td className="py-2">{REASON[r.reason]?.title ?? r.reason}</td>
                  <td className="py-2"><Link className="hover:underline" href={`/contacts/${r.contact_id_a}`}>#{r.contact_id_a}</Link> y <Link className="hover:underline" href={`/contacts/${r.contact_id_b}`}>#{r.contact_id_b}</Link></td>
                  <td className="py-2">{r.status === "merged" ? `Fusionados en #${Math.min(r.contact_id_a, r.contact_id_b)}` : "Personas distintas"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}

export default function ReviewPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Revisión de posibles duplicados</h1>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        Las pasadas 4 y 5 de la regla no fusionan nunca de forma automática: fusionar mal destruye datos. Mandan aquí
        los casos dudosos para que decida una persona. Al fusionar, sobrevive el contacto más antiguo y el otro queda
        apuntando a él, así que su identificador sigue funcionando. Todo se puede deshacer reconstruyendo desde las fuentes
        en <Link href="/admin" className="underline">Carga de datos</Link>.
      </p>
      <div className="mt-6">
        <Suspense fallback={<p className="text-sm text-neutral-500">Cargando…</p>}>
          <Queue />
        </Suspense>
      </div>
    </main>
  );
}
