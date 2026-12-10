import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lagree CRM",
  description: "CRM for a Lagree studio with a specialty café. All data is invented.",
};

const NAV = [
  { href: "/contacts", label: "Contacts" },
  { href: "/segments", label: "Segments" },
  { href: "/review", label: "Review" },
  { href: "/", label: "Data quality" },
  { href: "/admin", label: "Data loading" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-white text-neutral-900">
        <header className="border-b border-neutral-200">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3 text-sm">
            <Link href="/" className="font-semibold">Lagree CRM</Link>
            <nav className="flex flex-wrap gap-4 text-neutral-600">
              {NAV.map((n) => <Link key={n.href} href={n.href} className="hover:text-neutral-900">{n.label}</Link>)}
            </nav>
            <span className="ml-auto text-xs text-neutral-500">100% invented data</span>
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
