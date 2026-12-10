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
          {pending ? "Ejecutando…" : label}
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
        title="1 · Cargar las fuentes"
        help="Lee los cuatro CSV de /data y los guarda tal cual en las tablas source_*. Es idempotente: si lo pulsas dos veces no se duplica nada."
        label="Cargar datos"
        action={loadSources}
      />
      <Step
        title="2 · Resolver identidades"
        help="Ejecuta la regla de identidad en 6 pasadas sobre las filas que aún no tienen contacto. Idempotente: la segunda vez procesa 0 filas."
        label="Ejecutar resolución"
        action={runResolution}
      />
      <Step
        title="3 · Reconstruir desde cero (opcional)"
        help="Borra contactos, enlaces, interacciones y revisiones y los vuelve a calcular desde las fuentes, que nunca se tocan. Deshace cualquier fusión manual. Con los mismos datos salen exactamente los mismos números e identificadores. Los segmentos guardados se conservan."
        label="Reconstruir todo"
        action={rebuildAll}
      />
    </div>
  );
}
