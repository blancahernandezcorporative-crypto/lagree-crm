import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lagree CRM",
  description: "CRM de un estudio de Lagree con cafetería de especialidad. Datos inventados.",
};

const NAV = [
  { href: "/contacts", label: "Contactos" },
  { href: "/segments", label: "Segmentos" },
  { href: "/review", label: "Revisión" },
  { href: "/", label: "Calidad de datos" },
  { href: "/admin", label: "Carga de datos" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-white text-neutral-900">
        <header className="border-b border-neutral-200">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-6 px-6 py-3 text-sm">
            <Link href="/" className="font-semibold">Lagree CRM</Link>
            <nav className="flex gap-4 text-neutral-600">
              {NAV.map((n) => <Link key={n.href} href={n.href} className="hover:text-neutral-900">{n.label}</Link>)}
            </nav>
            <span className="ml-auto text-xs text-neutral-500">Datos 100 % inventados</span>
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
