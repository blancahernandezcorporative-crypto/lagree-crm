"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { previewSegment, saveSegment, type PreviewRow } from "./actions";
import { PRESETS, describeCriteria, type Criteria } from "@/lib/segments";
import { STAGE_LABEL } from "@/lib/types";

const fmt = (n: number) => new Intl.NumberFormat("es-ES", { useGrouping: "always" }).format(n);
const eur = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", useGrouping: "always" }).format(n);

function NumInput({ label, value, onChange, suffix }: { label: string; value?: number; onChange: (v?: number) => void; suffix: string }) {
  return (
    <label className="block text-sm">
      <span className="text-neutral-600">{label}</span>
      <div className="mt-1 flex items-center gap-2">
        <input type="number" min={0} value={value ?? ""} placeholder="—"
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          className="w-24 rounded border border-neutral-300 px-2 py-1.5" />
        <span className="text-xs text-neutral-500">{suffix}</span>
      </div>
    </label>
  );
}

export default function SegmentBuilder({ initial, initialName }: { initial: Criteria; initialName?: string }) {
  const [c, setC] = useState<Criteria>(initial);
  const [result, setResult] = useState<{ count: number; rows: PreviewRow[]; error?: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(initialName ?? "");
  const [desc, setDesc] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // El recuento se recalcula en cuanto cambia cualquier criterio, antes de exportar nada.
  useEffect(() => {
    const t = setTimeout(() => startTransition(async () => setResult(await previewSegment(c))), 250);
    return () => clearTimeout(t);
  }, [c]);

  const set = (patch: Partial<Criteria>) => { setSaveMsg(null); setC((prev) => ({ ...prev, ...patch })); };
  const toggleStage = (s: string) => {
    const cur = new Set(c.lifecycle ?? []);
    if (cur.has(s)) cur.delete(s); else cur.add(s);
    set({ lifecycle: [...cur] });
  };
  const exportHref = `/segments/export?c=${encodeURIComponent(JSON.stringify(c))}&name=${encodeURIComponent(name || "segmento")}`;

  return (
    <div className="grid gap-8 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium">Audiencias del plan de activación</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.name} type="button" title={p.why}
                onClick={() => { setC(p.criteria); setName(p.name); setSaveMsg(null); }}
                className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100">{p.name}</button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm text-neutral-600">Etapa</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {Object.entries(STAGE_LABEL).map(([k, v]) => (
              <label key={k} className="flex items-center gap-1 text-sm">
                <input type="checkbox" checked={c.lifecycle?.includes(k) ?? false} onChange={() => toggleStage(k)} /> {v}
              </label>
            ))}
          </div>
        </div>

        <NumInput label="Pidió la prueba y no ha comprado bono" value={c.trial_no_purchase_days} onChange={(v) => set({ trial_no_purchase_days: v })} suffix="días o más" />
        <NumInput label="Bono en vigor con pocas clases" value={c.max_classes_remaining} onChange={(v) => set({ max_classes_remaining: v })} suffix="clases o menos" />
        <NumInput label="Sin ninguna actividad desde hace" value={c.inactive_days} onChange={(v) => set({ inactive_days: v })} suffix="días" />
        <NumInput label="Con actividad en los últimos" value={c.active_within_days} onChange={(v) => set({ active_within_days: v })} suffix="días" />
        <NumInput label="Gasto total mínimo (clases + café)" value={c.min_spend} onChange={(v) => set({ min_spend: v })} suffix="€" />

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!c.cafe_never_class} onChange={(e) => set({ cafe_never_class: e.target.checked || undefined })} />
          Consume en la cafetería y nunca ha ido a clase
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!c.exclude_pending_review} onChange={(e) => set({ exclude_pending_review: e.target.checked || undefined })} />
          Excluir a quien tiene un posible duplicado sin revisar
        </label>

        <label className="block text-sm">
          <span className="text-neutral-600">Grupo de control (20 % fijo por contact_id)</span>
          <select value={c.holdout ?? ""} onChange={(e) => set({ holdout: (e.target.value || undefined) as Criteria["holdout"] })}
            className="mt-1 block rounded border border-neutral-300 px-2 py-1.5">
            <option value="">Incluir a todos</option><option value="exclude">Excluir el grupo de control (para enviar)</option>
            <option value="only">Solo el grupo de control (para medir)</option>
          </select>
        </label>

        <label className="block text-sm">
          <span className="text-neutral-600">Canal</span>
          <select value={c.channel ?? "any"} onChange={(e) => set({ channel: e.target.value as Criteria["channel"] })}
            className="mt-1 block rounded border border-neutral-300 px-2 py-1.5">
            <option value="any">Cualquiera</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option>
          </select>
        </label>

        <p className="rounded border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700">
          🔒 El consentimiento no es un filtro que se pueda quitar: la base de datos excluye siempre a quien no lo ha dado,
          en cualquier segmento y en cualquier exportación.
        </p>
        <button type="button" onClick={() => { setC({ channel: "any" }); setName(""); }} className="text-xs text-neutral-500 underline">Limpiar criterios</button>
      </div>

      {/* En pantallas estrechas el resultado va primero: el recuento se ve sin bajar */}
      <div className="order-first lg:order-none">
        <div className="flex flex-wrap items-baseline gap-4">
          <p className="text-4xl font-semibold tabular-nums">{result ? fmt(result.count) : "…"}</p>
          <p className="text-sm text-neutral-600">personas en esta audiencia {pending && "(calculando…)"}</p>
        </div>
        <p className="mt-1 text-xs text-neutral-500">{describeCriteria(c)}</p>
        {result?.error && <p className="mt-2 text-sm text-red-700">Error: {result.error}</p>}

        <div className="mt-4 flex flex-wrap items-end gap-3 rounded border border-neutral-200 p-4">
          <label className="text-sm">
            <span className="text-neutral-600">Nombre del segmento</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block w-64 rounded border border-neutral-300 px-2 py-1.5" />
          </label>
          <label className="text-sm">
            <span className="text-neutral-600">Para qué (opcional)</span>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} className="mt-1 block w-64 rounded border border-neutral-300 px-2 py-1.5" />
          </label>
          <button type="button"
            onClick={() => startTransition(async () => {
              const r = await saveSegment(name, desc, c);
              setSaveMsg(r.ok ? "Guardado. Se ha guardado la regla, no las personas: al reabrirlo se recalcula." : `Error: ${r.error}`);
            })}
            className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Guardar segmento</button>
          <a href={exportHref} className="rounded border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100">Exportar CSV</a>
        </div>
        {saveMsg && <p className="mt-2 text-sm text-neutral-700">{saveMsg}</p>}

        <table className="mt-6 w-full text-sm">
          <thead className="text-left text-neutral-500">
            <tr><th className="py-2">Persona</th><th className="py-2">Etapa</th><th className="py-2">Canal</th><th className="py-2 text-right">Clases que quedan</th><th className="py-2 text-right">Gasto</th></tr>
          </thead>
          <tbody>
            {(result?.rows ?? []).map((r) => (
              <tr key={r.contact_id} className="border-t border-neutral-100">
                <td className="py-1.5"><Link href={`/contacts/${r.contact_id}`} className="hover:underline">{[r.first_name, r.last_name].filter(Boolean).join(" ") || "(sin nombre)"}</Link></td>
                <td className="py-1.5 text-xs">{STAGE_LABEL[r.lifecycle_stage]}</td>
                <td className="py-1.5 text-xs">{[r.can_email && "Email", r.can_whatsapp && "WhatsApp"].filter(Boolean).join(" · ")}</td>
                <td className="py-1.5 text-right tabular-nums">{r.active_pack_remaining ?? "—"}</td>
                <td className="py-1.5 text-right tabular-nums">{eur(r.spend_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {result && result.count > result.rows.length && (
          <p className="mt-2 text-xs text-neutral-500">Se muestran {result.rows.length} de {fmt(result.count)}. La exportación incluye a todos.</p>
        )}
      </div>
    </div>
  );
}
