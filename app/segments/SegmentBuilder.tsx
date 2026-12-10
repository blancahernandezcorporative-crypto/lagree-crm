"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { previewSegment, saveSegment, type PreviewRow } from "./actions";
import { PRESETS, describeCriteria, type Criteria } from "@/lib/segments";
import { STAGE_LABEL } from "@/lib/types";

const fmt = (n: number) => new Intl.NumberFormat("en-GB").format(n);
const eur = (n: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }).format(n);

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

  // The count is recomputed as soon as any criterion changes, before anything is exported.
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
  const exportHref = `/segments/export?c=${encodeURIComponent(JSON.stringify(c))}&name=${encodeURIComponent(name || "segment")}`;

  return (
    <div className="grid gap-8 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium">Audiences from the activation plan</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.name} type="button" title={p.why}
                onClick={() => { setC(p.criteria); setName(p.name); setSaveMsg(null); }}
                className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100">{p.name}</button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm text-neutral-600">Stage</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {Object.entries(STAGE_LABEL).map(([k, v]) => (
              <label key={k} className="flex items-center gap-1 text-sm">
                <input type="checkbox" checked={c.lifecycle?.includes(k) ?? false} onChange={() => toggleStage(k)} /> {v}
              </label>
            ))}
          </div>
        </div>

        <NumInput label="Requested a trial and never bought a pack" value={c.trial_no_purchase_days} onChange={(v) => set({ trial_no_purchase_days: v })} suffix="days or more" />
        <NumInput label="Active pack with few classes left" value={c.max_classes_remaining} onChange={(v) => set({ max_classes_remaining: v })} suffix="classes or fewer" />
        <NumInput label="No activity at all for" value={c.inactive_days} onChange={(v) => set({ inactive_days: v })} suffix="days" />
        <NumInput label="Active within the last" value={c.active_within_days} onChange={(v) => set({ active_within_days: v })} suffix="days" />
        <NumInput label="Minimum total spend (classes + café)" value={c.min_spend} onChange={(v) => set({ min_spend: v })} suffix="€" />

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!c.cafe_never_class} onChange={(e) => set({ cafe_never_class: e.target.checked || undefined })} />
          Buys at the café and has never taken a class
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!c.exclude_pending_review} onChange={(e) => set({ exclude_pending_review: e.target.checked || undefined })} />
          Exclude anyone with a possible duplicate not yet reviewed
        </label>

        <label className="block text-sm">
          <span className="text-neutral-600">Control group (fixed 20% by contact_id)</span>
          <select value={c.holdout ?? ""} onChange={(e) => set({ holdout: (e.target.value || undefined) as Criteria["holdout"] })}
            className="mt-1 block rounded border border-neutral-300 px-2 py-1.5">
            <option value="">Include everyone</option><option value="exclude">Exclude the control group (to send)</option>
            <option value="only">Control group only (to measure)</option>
          </select>
        </label>

        <label className="block text-sm">
          <span className="text-neutral-600">Channel</span>
          <select value={c.channel ?? "any"} onChange={(e) => set({ channel: e.target.value as Criteria["channel"] })}
            className="mt-1 block rounded border border-neutral-300 px-2 py-1.5">
            <option value="any">Any</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option>
          </select>
        </label>

        <p className="rounded border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700">
          🔒 Consent is not a filter you can remove: the database always excludes anyone who has not given it,
          in every segment and every export.
        </p>
        <button type="button" onClick={() => { setC({ channel: "any" }); setName(""); }} className="text-xs text-neutral-500 underline">Clear criteria</button>
      </div>

      {/* On narrow screens the result comes first, so the count is visible without scrolling */}
      <div className="order-first lg:order-none">
        <div className="flex flex-wrap items-baseline gap-4">
          <p className="text-4xl font-semibold tabular-nums">{result ? fmt(result.count) : "…"}</p>
          <p className="text-sm text-neutral-600">people in this audience {pending && "(calculating…)"}</p>
        </div>
        <p className="mt-1 text-xs text-neutral-500">{describeCriteria(c)}</p>
        {result?.error && <p className="mt-2 text-sm text-red-700">Error: {result.error}</p>}

        <div className="mt-4 flex flex-wrap items-end gap-3 rounded border border-neutral-200 p-4">
          <label className="text-sm">
            <span className="text-neutral-600">Segment name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block w-64 rounded border border-neutral-300 px-2 py-1.5" />
          </label>
          <label className="text-sm">
            <span className="text-neutral-600">Purpose (optional)</span>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} className="mt-1 block w-64 rounded border border-neutral-300 px-2 py-1.5" />
          </label>
          <button type="button"
            onClick={() => startTransition(async () => {
              const r = await saveSegment(name, desc, c);
              setSaveMsg(r.ok ? "Saved. The rule was saved, not the people: it is recomputed when reopened." : `Error: ${r.error}`);
            })}
            className="rounded bg-neutral-900 px-4 py-2 text-sm text-white">Save segment</button>
          <a href={exportHref} className="rounded border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100">Export CSV</a>
        </div>
        {saveMsg && <p className="mt-2 text-sm text-neutral-700">{saveMsg}</p>}

        <table className="mt-6 w-full text-sm">
          <thead className="text-left text-neutral-500">
            <tr><th className="py-2">Person</th><th className="py-2">Stage</th><th className="py-2">Channel</th><th className="py-2 text-right">Classes left</th><th className="py-2 text-right">Spend</th></tr>
          </thead>
          <tbody>
            {(result?.rows ?? []).map((r) => (
              <tr key={r.contact_id} className="border-t border-neutral-100">
                <td className="py-1.5"><Link href={`/contacts/${r.contact_id}`} className="hover:underline">{[r.first_name, r.last_name].filter(Boolean).join(" ") || "(no name)"}</Link></td>
                <td className="py-1.5 text-xs">{STAGE_LABEL[r.lifecycle_stage]}</td>
                <td className="py-1.5 text-xs">{[r.can_email && "Email", r.can_whatsapp && "WhatsApp"].filter(Boolean).join(" · ")}</td>
                <td className="py-1.5 text-right tabular-nums">{r.active_pack_remaining ?? "—"}</td>
                <td className="py-1.5 text-right tabular-nums">{eur(r.spend_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {result && result.count > result.rows.length && (
          <p className="mt-2 text-xs text-neutral-500">Showing {result.rows.length} of {fmt(result.count)}. The export includes everyone.</p>
        )}
      </div>
    </div>
  );
}
