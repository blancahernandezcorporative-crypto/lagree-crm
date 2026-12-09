import AdminPanel from "./AdminPanel";

export const metadata = { title: "Carga de datos · Lagree CRM" };

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Carga de datos</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Los datos son inventados (ver <code>data/ground_truth/GROUND_TRUTH.md</code> en el repositorio).
        Ambos pasos se pueden repetir sin crear duplicados.
      </p>
      <div className="mt-8"><AdminPanel /></div>
    </main>
  );
}
