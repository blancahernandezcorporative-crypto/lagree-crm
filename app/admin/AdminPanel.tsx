"use client";

import { useActionState } from "react";
import { loadSources, rebuildAll, runResolution, type LoadResult } from "./actions";

function Step({ title, help, action, label }: {
  title: string; help: string; label: string; action: () => Promise<LoadResult>;
}) {
  const [state, run, pending] = useActionState<LoadResult | null>(async () => action(), null);
  return (
    <section className="rounded border border-neutral-200 p-5">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-neutral-600">{help}</p>
      <form action={run} className="mt-4">
        <button disabled={pending} className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50">
          {pending ? "Running…" : label}
        </button>
      </form>
      {state && (
        <ul className={`mt-4 space-y-1 font-mono text-xs ${state.ok ? "text-neutral-800" : "text-red-700"}`}>
          {state.lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
    </section>
  );
}

export default function AdminPanel() {
  return (
    <div className="space-y-6">
      <Step
        title="1 · Load the sources"
        help="Reads the four CSV files in /data and stores them as they are in the source_* tables. Idempotent: pressing it twice duplicates nothing."
        label="Load data"
        action={loadSources}
      />
      <Step
        title="2 · Resolve identities"
        help="Runs the 6-pass identity rule on the rows that do not have a contact yet. Idempotent: the second run processes 0 rows."
        label="Run resolution"
        action={runResolution}
      />
      <Step
        title="3 · Rebuild from scratch (optional)"
        help="Deletes contacts, links, interactions and reviews and recomputes them from the sources, which are never touched. Undoes any manual merge. The same data gives exactly the same numbers and IDs. Saved segments are kept."
        label="Rebuild everything"
        action={rebuildAll}
      />
    </div>
  );
}
