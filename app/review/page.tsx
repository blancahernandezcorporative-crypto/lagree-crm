import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { fmtDate, fmtEur, fmtInt } from "@/lib/format";
import { fullName, STAGE_LABEL, type ContactMetrics } from "@/lib/types";
import { mergePair, rejectPair } from "./actions";

export const metadata = { title: "Duplicate review · Lagree CRM" };

type Review = { review_id: number; contact_id_a: number; contact_id_b: number; reason: string; status: string; created_at: string };

const REASON: Record<string, { title: string; hint: string }> = {
  p4_same_email_diff_phone: {
    title: "Same email, different mobiles",
    hint: "Usually a couple or a family sharing an email. If the names differ, they are almost certainly two people.",
  },
  p5_same_name: {
    title: "Only the name matches",
    hint: "It may be the same person with another email, or two people with the same name. With nothing else in common, the rule does not take the risk.",
  },
};

function Side({ c }: { c: ContactMetrics | undefined }) {
  if (!c) return <div className="text-sm text-neutral-400">(contact not available)</div>;
  return (
    <div className="text-sm">
      <Link href={`/contacts/${c.contact_id}`} className="font-medium hover:underline">{fullName(c)}</Link>
      <span className="ml-2 font-mono text-xs text-neutral-500">#{c.contact_id}</span>
      <dl className="mt-2 grid grid-cols-[7rem_1fr] gap-x-2 gap-y-0.5 text-xs">
        <dt className="text-neutral-500">Email</dt><dd>{c.email_norm ?? "—"}</dd>
        <dt className="text-neutral-500">Mobile</dt><dd>{c.phone_norm ?? "—"}</dd>
        <dt className="text-neutral-500">Instagram</dt><dd>{c.instagram ?? "—"}</dd>
        <dt className="text-neutral-500">Stage</dt><dd>{STAGE_LABEL[c.lifecycle_stage]}</dd>
        <dt className="text-neutral-500">Sources</dt><dd>{c.sources}</dd>
        <dt className="text-neutral-500">First seen</dt><dd>{fmtDate(c.first_seen_at)}</dd>
        <dt className="text-neutral-500">Classes · café</dt><dd>{fmtInt(c.classes_attended)} · {fmtInt(c.cafe_visits)}</dd>
        <dt className="text-neutral-500">Spend</dt><dd>{fmtEur(c.spend_total)}</dd>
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
      <p className="text-sm text-neutral-600">{fmtInt(pending.length)} pending · {fmtInt(done.length)} resolved</p>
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
                <button className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Same person: merge</button>
              </form>
              <form action={rejectPair}>
                <input type="hidden" name="review_id" value={r.review_id} />
                <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100">Different people</button>
              </form>
            </div>
          </section>
        ))}
      </div>

      {done.length > 0 && (
        <>
          <h2 className="mt-10 text-lg font-semibold">Resolved</h2>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-neutral-500"><tr><th className="py-2">Reason</th><th className="py-2">Contacts</th><th className="py-2">Decision</th></tr></thead>
            <tbody>
              {done.map((r) => (
                <tr key={r.review_id} className="border-t border-neutral-100">
                  <td className="py-2">{REASON[r.reason]?.title ?? r.reason}</td>
                  <td className="py-2"><Link className="hover:underline" href={`/contacts/${r.contact_id_a}`}>#{r.contact_id_a}</Link> and <Link className="hover:underline" href={`/contacts/${r.contact_id_b}`}>#{r.contact_id_b}</Link></td>
                  <td className="py-2">{r.status === "merged" ? `Merged into #${Math.min(r.contact_id_a, r.contact_id_b)}` : "Different people"}</td>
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
      <h1 className="text-2xl font-semibold">Review of possible duplicates</h1>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        Passes 4 and 5 of the rule never merge automatically: a wrong merge destroys data. They send doubtful cases
        here so that a person decides. When merging, the oldest contact survives and the other one points to it, so its
        identifier keeps working. Everything can be undone by rebuilding from the sources in{" "}
        <Link href="/admin" className="underline">Data loading</Link>.
      </p>
      <div className="mt-6">
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
          <Queue />
        </Suspense>
      </div>
    </main>
  );
}
