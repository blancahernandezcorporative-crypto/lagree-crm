// Un segmento es una REGLA (este objeto), no una lista de personas.
// Se guarda la regla; cada vez que se abre, se vuelve a calcular.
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

// Solo se aceptan claves y valores conocidos. El consentimiento NO es una clave:
// se aplica siempre dentro de la base de datos (función segment_members).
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
  if (c.lifecycle?.length) parts.push(`etapa: ${c.lifecycle.join(" o ")}`);
  if (c.trial_no_purchase_days != null) parts.push(`pidió la prueba hace más de ${c.trial_no_purchase_days} días y nunca compró`);
  if (c.max_classes_remaining != null) parts.push(`bono en vigor con ${c.max_classes_remaining} clases o menos`);
  if (c.inactive_days != null) parts.push(`sin actividad en ${c.inactive_days} días`);
  if (c.active_within_days != null) parts.push(`con actividad en los últimos ${c.active_within_days} días`);
  if (c.min_spend != null) parts.push(`gasto total ≥ ${c.min_spend} €`);
  if (c.cafe_never_class) parts.push("consume en la cafetería y nunca ha ido a clase");
  if (c.acquisition_source) parts.push(`llegó por: ${c.acquisition_source}`);
  if (c.exclude_pending_review) parts.push("sin duplicados pendientes de revisión");
  if (c.holdout === "exclude") parts.push("sin el grupo de control (20 %)");
  if (c.holdout === "only") parts.push("solo el grupo de control (20 %)");
  parts.push(`canal: ${c.channel === "email" ? "email" : c.channel === "whatsapp" ? "WhatsApp" : "cualquiera"} (siempre con consentimiento)`);
  return parts.join(" · ");
}

// Las audiencias del menú de activación del brief que encajan con el estudio
export const PRESETS: { name: string; why: string; criteria: Criteria }[] = [
  {
    name: "Prueba sin compra (más de 14 días)",
    why: "Secuencia de conversión. Es la única audiencia donde un descuento está justificado.",
    criteria: { trial_no_purchase_days: 14, exclude_pending_review: true, holdout: "exclude", channel: "any" },
  },
  {
    name: "Bono a punto de acabarse (≤ 2 clases)",
    why: "Recordatorio de renovación en el momento justo: el ingreso más fácil del CRM.",
    criteria: { max_classes_remaining: 2, channel: "any" },
  },
  {
    name: "Cafetería sí, clases nunca",
    why: "Venta cruzada: ya entran por la puerta; invitarles a una clase de prueba.",
    criteria: { cafe_never_class: true, channel: "any" },
  },
  {
    name: "Ex-alumnas sin venir en 90 días",
    why: "Reactivación con una parada definida y supresión de quien no responda.",
    criteria: { lifecycle: ["lapsed"], inactive_days: 90, channel: "any" },
  },
  {
    name: "Mejores clientas (gasto ≥ 600 €)",
    why: "Sin descuento: acceso prioritario a horarios. No cuesta nada y protege el margen.",
    criteria: { min_spend: 600, channel: "any" },
  },
];
