// A segment is a RULE (this object), not a list of people.
// The rule is what gets saved; every time it is opened, it is evaluated again.
export type Criteria = {
  lifecycle?: string[];
  trial_no_purchase_days?: number;
  max_classes_remaining?: number;
  inactive_days?: number;
  active_within_days?: number;
  min_spend?: number;
  cafe_never_class?: boolean;
  acquisition_source?: string;
  exclude_pending_review?: boolean;
  holdout?: "exclude" | "only";
  channel?: "email" | "whatsapp" | "any";
};

const STAGES = ["lead", "cafe_only", "active_pack", "lapsed"];
const SOURCES = ["bookings", "packs", "cafe", "trial"];
const NUM_KEYS = ["trial_no_purchase_days", "max_classes_remaining", "inactive_days", "active_within_days", "min_spend"] as const;

// Only known keys and values are accepted. Consent is NOT a key: it is always
// applied inside the database (segment_members function).
export function cleanCriteria(input: unknown): Criteria {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: Criteria = {};
  if (Array.isArray(raw.lifecycle)) {
    const l = raw.lifecycle.filter((s): s is string => typeof s === "string" && STAGES.includes(s));
    if (l.length) out.lifecycle = l;
  }
  for (const k of NUM_KEYS) {
    const v = raw[k];
    if (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0) out[k] = Number(v);
  }
  if (raw.cafe_never_class === true) out.cafe_never_class = true;
  if (typeof raw.acquisition_source === "string" && SOURCES.includes(raw.acquisition_source)) out.acquisition_source = raw.acquisition_source;
  if (raw.exclude_pending_review === true) out.exclude_pending_review = true;
  if (raw.holdout === "exclude" || raw.holdout === "only") out.holdout = raw.holdout;
  out.channel = raw.channel === "email" || raw.channel === "whatsapp" ? raw.channel : "any";
  return out;
}

export function describeCriteria(c: Criteria): string {
  const parts: string[] = [];
  if (c.lifecycle?.length) parts.push(`stage: ${c.lifecycle.join(" or ")}`);
  if (c.trial_no_purchase_days != null) parts.push(`requested a trial more than ${c.trial_no_purchase_days} days ago and never bought a pack`);
  if (c.max_classes_remaining != null) parts.push(`active pack with ${c.max_classes_remaining} classes or fewer left`);
  if (c.inactive_days != null) parts.push(`no activity in ${c.inactive_days} days`);
  if (c.active_within_days != null) parts.push(`active in the last ${c.active_within_days} days`);
  if (c.min_spend != null) parts.push(`total spend ≥ €${c.min_spend}`);
  if (c.cafe_never_class) parts.push("buys at the café and has never taken a class");
  if (c.acquisition_source) parts.push(`acquired via: ${c.acquisition_source}`);
  if (c.exclude_pending_review) parts.push("no possible duplicates pending review");
  if (c.holdout === "exclude") parts.push("control group (20%) excluded");
  if (c.holdout === "only") parts.push("control group (20%) only");
  parts.push(`channel: ${c.channel === "email" ? "email" : c.channel === "whatsapp" ? "WhatsApp" : "any"} (always with consent)`);
  return parts.join(" · ");
}

// The audiences from the brief's activation menu that fit the studio
export const PRESETS: { name: string; why: string; criteria: Criteria }[] = [
  {
    name: "Trial, no purchase (14+ days)",
    why: "Conversion sequence. The only audience where a discount is justified.",
    criteria: { trial_no_purchase_days: 14, exclude_pending_review: true, holdout: "exclude", channel: "any" },
  },
  {
    name: "Pack almost used up (≤ 2 classes)",
    why: "Renewal reminder at the right moment: the easiest revenue in the CRM.",
    criteria: { max_classes_remaining: 2, channel: "any" },
  },
  {
    name: "Café yes, classes never",
    why: "Cross-sell: they already walk in; invite them to a trial class.",
    criteria: { cafe_never_class: true, channel: "any" },
  },
  {
    name: "Lapsed clients, 90+ days",
    why: "Win-back with a defined stop and suppression of non-responders.",
    criteria: { lifecycle: ["lapsed"], inactive_days: 90, channel: "any" },
  },
  {
    name: "Best clients (spend ≥ €600)",
    why: "No discount: priority access to class times. Costs nothing and protects margin.",
    criteria: { min_spend: 600, channel: "any" },
  },
];
