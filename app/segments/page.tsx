import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { fmtDate, fmtInt } from "@/lib/format";
import { cleanCriteria, describeCriteria, type Criteria } from "@/lib/segments";
import SegmentBuilder from "./SegmentBuilder";

export const metadata = { title: "Segments · Lagree CRM" };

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
  // key: opening another saved segment starts the builder fresh with its rule
  return <SegmentBuilder key={String(s ?? "new")} initial={initial} initialName={initialName} />;
}

async function SavedSegments() {
  await connection(); // live data, never at build time
  const supabase = db();
  const { data, error } = await supabase.from("segment").select("*").order("created_at", { ascending: false });
  if (error) return <p className="text-sm text-red-700">Error: {error.message}</p>;
  const saved = (data ?? []) as Saved[];
  if (!saved.length) return <p className="text-sm text-neutral-500">No saved segments yet.</p>;
  // The count is recomputed every time: the rule was saved, not the list.
  const counts = await Promise.all(saved.map((g) => supabase.rpc("segment_count", { criteria: cleanCriteria(g.criteria) })));
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-neutral-500">
        <tr><th className="py-2">Segment</th><th className="py-2">Saved rule</th><th className="py-2 text-right">People today</th><th className="py-2">Created</th><th className="py-2"></th></tr>
      </thead>
      <tbody>
        {saved.map((g, i) => (
          <tr key={g.segment_id} className="border-t border-neutral-100 align-top">
            <td className="py-2 pr-3 font-medium">{g.name}{g.description && <div className="text-xs font-normal text-neutral-500">{g.description}</div>}</td>
            <td className="py-2 pr-3 text-xs text-neutral-600">{describeCriteria(cleanCriteria(g.criteria))}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(Number(counts[i].data ?? 0))}</td>
            <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(g.created_at)}</td>
            <td className="py-2 whitespace-nowrap text-right">
              <Link href={`/segments?s=${g.segment_id}`} className="underline">Open</Link>{" · "}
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
      <h1 className="text-2xl font-semibold">Segments</h1>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        A segment is a rule that returns a live list, not a frozen file. The count changes as soon as the criteria
        change, and saving stores the definition: when it is reopened, it is recomputed with the data of that moment.
      </p>

      <div className="mt-8">
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
          <Builder searchParams={props.searchParams} />
        </Suspense>
      </div>

      <h2 className="mt-12 text-lg font-semibold">Saved segments</h2>
      <div className="mt-3">
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
          <SavedSegments />
        </Suspense>
      </div>

      <h2 className="mt-12 text-lg font-semibold">What is exported and what is not</h2>
      <p className="mt-2 max-w-3xl text-sm text-neutral-700">
        The CSV only carries what a campaign needs: <code>contact_id</code>, first name, a single channel per person
        (email if possible, otherwise WhatsApp) and only that channel&apos;s address, always with consent. No surnames,
        spend, history, Instagram, stage or dates: the sending tool does not need them, and every field that leaves the
        CRM is one more field that can leak.
      </p>

      <h2 className="mt-12 text-lg font-semibold">Journey trigger: from trial class to first pack</h2>
      <dl className="mt-3 grid max-w-4xl gap-3 text-sm sm:grid-cols-[12rem_1fr]">
        <dt className="font-medium">Event that starts it</dt>
        <dd>14 days have passed since the person requested a trial class and they have not bought any pack.</dd>
        <dt className="font-medium">Who enters</dt>
        <dd>Leads with consent and a valid channel: the &laquo;Trial, no purchase (14+ days)&raquo; segment, which already
          applies the exclusions below except the 90-day one, which belongs to the sending tool.</dd>
        <dt className="font-medium">Who is excluded</dt>
        <dd>Anyone who buys a pack at any point (they leave the journey at that moment), anyone without consent, anyone
          pending review as a possible duplicate, and anyone who already received this journey in the last 90 days.</dd>
        <dt className="font-medium">Messages</dt>
        <dd>Day 14: reminder of their trial class with class times at their usual hour. Day 21: one discount on a first
          5-class pack. Day 28: end; anyone who neither opens nor buys is suppressed for 90 days.</dd>
        <dt className="font-medium">Control group</dt>
        <dd>20% of the people who enter receive nothing, chosen in a fixed way by <code>contact_id</code> (remainder of
          dividing by 5 equals 0). In the builder, &laquo;Exclude the control group&raquo; gives the send list and
          &laquo;Control group only&raquo; gives the comparison list.</dd>
        <dt className="font-medium">How we know it worked</dt>
        <dd>Conversion to a first pack within 30 days: group that receives vs control group. If the difference does not pay
          for the discount, the discount goes.</dd>
      </dl>
    </main>
  );
}
