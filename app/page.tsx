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
      <p className="text-sm text-neutral-500 tabular-nums">of {fmtInt(total)} · {fmtPct(value, total)}</p>
      <p className="mt-3 text-sm">{why}</p>
      <p className="mt-2 font-mono text-[11px] text-neutral-400">{sql}</p>
    </div>
  );
}

const PASS_LABEL: Record<string, string> = {
  p1_email: "P1 · Same email (and compatible mobile) → merged",
  p2_phone: "P2 · Same mobile, no conflicting email → merged",
  p3_phone_diff_email: "P3 · Same mobile, different emails → merged and flagged",
  p4_new_pending_review: "P4 · Same email, different mobile → NOT merged, sent to review",
  p5_new_pending_review: "P5 · Only the name matches → NOT merged, sent to review",
  p6_new: "P6 · Nothing matches → new contact",
};

async function QualityPanel() {
  await connection(); // live data: read on every visit, never at build time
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
    return <p className="text-sm text-red-700">Could not read the database: {error?.message}</p>;
  }
  if (q.contacts_total === 0) {
    return <p className="text-sm text-neutral-600">No contacts yet. Go to <a className="underline" href="/admin">Data loading</a>.</p>;
  }
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card title="Contacts with a usable email" value={q.with_usable_email} total={q.contacts_total}
          why="The ceiling of any email campaign." sql="v_data_quality.with_usable_email" />
        <Card title="Contacts with consent" value={q.with_consent} total={q.contacts_total}
          why="The legal ceiling: without consent, nothing is sent." sql="v_data_quality.with_consent" />
        <Card title="Duplicates found and merged" value={q.duplicates_merged} total={q.naive_customers}
          why={`Adding up what each system thinks are its customers gives ${fmtInt(q.naive_customers)}; there are really ${fmtInt(q.contacts_total)} people.`}
          sql="naive_customers − contacts_total" />
        <Card title="Source rows unresolved" value={q.source_rows_unresolved} total={q.source_rows_total}
          why="Café tickets with no mobile (or a mistyped one): purchases that cannot be attributed to anyone."
          sql="source_* rows with no link in contact_source_link" />
        <Card title="Contacts with no activity in 24 months" value={q.stale_24m} total={q.contacts_total}
          why="Stale data: candidates for clean-up or one last win-back." sql="v_data_quality.stale_24m" />
        <Card title="Contacts reachable on no channel" value={q.reachable_no_channel} total={q.contacts_total}
          why="Stored, but impossible to contact: no valid email/mobile, or no consent."
          sql="not can_email and not can_whatsapp" />
      </div>

      <h2 className="mt-10 text-lg font-semibold">What the identity rule did with each row</h2>
      <table className="mt-3 w-full text-sm">
        <thead className="text-left text-neutral-500">
          <tr><th className="py-2">Pass</th><th className="py-2 text-right">Source rows</th><th className="py-2 text-right">Contacts</th></tr>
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
            <td className="py-2">Unresolved (no identifier at all)</td>
            <td className="py-2 text-right tabular-nums">{fmtInt(q.source_rows_unresolved)}</td>
            <td className="py-2 text-right">—</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-sm text-neutral-600">
        Pending human review: {fmtInt(q.pending_review)} · Contacts merged with a flag (same mobile, different email): {fmtInt(q.flagged_contacts)}
      </p>
    </>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Data quality</h1>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        A Lagree studio with a specialty café. Classes (booking app), café (till) and trial class (web form)
        merged into one record per person. Every number is computed live from the database.
      </p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
          <QualityPanel />
        </Suspense>
      </div>
    </main>
  );
}
