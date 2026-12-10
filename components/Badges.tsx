import { STAGE_LABEL } from "@/lib/types";

export function StageBadge({ stage }: { stage: string }) {
  const color: Record<string, string> = {
    active_pack: "bg-emerald-50 text-emerald-800 border-emerald-200",
    lapsed: "bg-amber-50 text-amber-800 border-amber-200",
    lead: "bg-sky-50 text-sky-800 border-sky-200",
    cafe_only: "bg-neutral-50 text-neutral-700 border-neutral-200",
  };
  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-xs ${color[stage] ?? ""}`}>
      {STAGE_LABEL[stage] ?? stage}
    </span>
  );
}

// Consent is always visible: what this person can be sent, and on which channel.
export function ConsentBadge({ canEmail, canWhatsapp }: { canEmail: boolean; canWhatsapp: boolean }) {
  if (!canEmail && !canWhatsapp) {
    return <span className="inline-block rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-800">Not contactable</span>;
  }
  return (
    <span className="inline-flex gap-1">
      {canEmail && <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">Email ✓</span>}
      {canWhatsapp && <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">WhatsApp ✓</span>}
    </span>
  );
}
