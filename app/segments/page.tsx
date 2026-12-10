import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { fmtDate, fmtInt } from "@/lib/format";
import { cleanCriteria, describeCriteria, type Criteria } from "@/lib/segments";
import SegmentBuilder from "./SegmentBuilder";

export const metadata = { title: "Segmentos · Lagree CRM" };

type Saved = { segment_id: number; name: string; description: string | null; criteria: Criteria; created_at: string };
type SP = Promise<{ [k: string]: string | string[] | undefined }>;

async function Builder({ searchParams }: { searchParams: SP }) {
  const { s } = await searchParams;
  let initial: Criteria = { channel: "any" };
  let initialName: string | undefined;
  if (typeof s === "string" && Number(s) > 0) {
    const { data } = await db().from("segment").select("name,criteria").eq("segment_id", Number(s)).maybeSingle();
    if (data) { initial = cleanCriteria(data.criteria); initialName = data.name; }
  }
  // key: al abrir otro segmento guardado, el constructor arranca de cero con su regla
  return <SegmentBuilder key={String(s ?? "new")} initial={initial} initialName={initialName} />;
}

async function SavedSegments() {
  await connection(); // datos en vivo, no al compilar
  const supabase = db();
  const { data, error } = await supabase.from("segment").select("*").order("created_at", { ascending: false });
  if (error) return <p className="text-sm text-red-700">Error: {error.message}</p>;
  const saved = (data ?? []) as Saved[];
  if (!saved.length) return <p className="text-sm text-neutral-500">Aún no hay segmentos guardados.</p>;
  // El recuento se vuelve a calcular cada vez: se guardó la regla, no la lista.
  const counts = await Promise.all(saved.map((g) => supabase.rpc("segment_count", { criteria: cleanCriteria(g.criteria) })));
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-neutral-500">
        <tr><th className="py-2">Segmento</th><th className="py-2">Regla guardada</th><th className="py-2 text-right">Personas hoy</th><th className="py-2">Creado</th><th className="py-2"></th></tr>
      </thead>
      <tbody>
        {saved.map((g, i) => (
          <tr key={g.segment_id} className="border-t border-neutral-100 align-top">
            <td className="py-2 pr-3 font-medium">{g.name}{g.description && <div className="text-xs font-normal text-neutral-500">{g.description}</div>}</td>
            <td className="py-2 pr-3 text-xs text-neutral-600">{describeCriteria(cleanCriteria(g.criteria))}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(Number(counts[i].data ?? 0))}</td>
            <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(g.created_at)}</td>
            <td className="py-2 whitespace-nowrap text-right">
              <Link href={`/segments?s=${g.segment_id}`} className="underline">Abrir</Link>{" · "}
              <a href={`/segments/export?s=${g.segment_id}`} className="underline">CSV</a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function SegmentsPage(props: PageProps<"/segments">) {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Segmentos</h1>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        Un segmento es una regla que devuelve una lista viva, no un fichero congelado. El recuento cambia en cuanto
        cambian los criterios, y al guardar se guarda la definición: cuando se reabre, se vuelve a calcular con los datos de ese momento.
      </p>

      <div className="mt-8">
        <Suspense fallback={<p className="text-sm text-neutral-500">Cargando…</p>}>
          <Builder searchParams={props.searchParams} />
        </Suspense>
      </div>

      <h2 className="mt-12 text-lg font-semibold">Segmentos guardados</h2>
      <div className="mt-3">
        <Suspense fallback={<p className="text-sm text-neutral-500">Cargando…</p>}>
          <SavedSegments />
        </Suspense>
      </div>

      <h2 className="mt-12 text-lg font-semibold">Qué se exporta y qué no</h2>
      <p className="mt-2 max-w-3xl text-sm text-neutral-700">
        El CSV solo lleva lo que necesita una campaña: <code>contact_id</code>, nombre de pila, un único canal por persona
        (email si se puede; si no, WhatsApp) y solo la dirección de ese canal, siempre con consentimiento. No salen apellidos, gasto, historial, Instagram, etapa ni fechas:
        la herramienta de envío no los necesita, y cada dato que sale del CRM es un dato más que se puede filtrar.
      </p>

      <h2 className="mt-12 text-lg font-semibold">Disparador de journey: de la clase de prueba al primer bono</h2>
      <dl className="mt-3 grid max-w-4xl gap-3 text-sm sm:grid-cols-[12rem_1fr]">
        <dt className="font-medium">Evento que lo inicia</dt>
        <dd>Han pasado 14 días desde que la persona pidió la clase de prueba y no ha comprado ningún bono.</dd>
        <dt className="font-medium">Quién entra</dt>
        <dd>Leads con consentimiento y un canal válido: el segmento &laquo;Prueba sin compra (más de 14 días)&raquo;, que ya aplica las exclusiones de abajo salvo la de los 90 días, que corresponde a la herramienta de envío.</dd>
        <dt className="font-medium">Quién queda fuera</dt>
        <dd>Quien compra un bono en cualquier momento (sale del journey en ese instante), quien no tiene consentimiento,
          quien está pendiente de revisión como posible duplicado y quien ya recibió este journey en los últimos 90 días.</dd>
        <dt className="font-medium">Mensajes</dt>
        <dd>Día 14: recordatorio con su clase de prueba y horarios a su hora habitual. Día 21: único descuento en el primer bono de 5 clases.
          Día 28: fin; quien no abra ni compre queda suprimido 90 días.</dd>
        <dt className="font-medium">Grupo de control</dt>
        <dd>El 20 % de quienes entran, elegido de forma fija por <code>contact_id</code> (resto de dividir entre 5 igual a 0), no recibe nada.
          En el constructor: &laquo;Excluir el grupo de control&raquo; da la lista de envío y &laquo;Solo el grupo de control&raquo; da la lista con la que comparar.</dd>
        <dt className="font-medium">Cómo se sabe si funcionó</dt>
        <dd>Conversión a primer bono en 30 días: grupo que recibe frente a grupo de control. Si la diferencia no compensa el descuento, se quita el descuento.</dd>
      </dl>
    </main>
  );
}
