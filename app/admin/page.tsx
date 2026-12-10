import AdminPanel from "./AdminPanel";

export const metadata = { title: "Data loading · Lagree CRM" };

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Data loading</h1>
      <p className="mt-2 text-sm text-neutral-600">
        All data is invented (see <code>data/ground_truth/GROUND_TRUTH.md</code> in the repository).
        Every step can be repeated without creating duplicates.
      </p>
      <div className="mt-8"><AdminPanel /></div>
    </main>
  );
}
