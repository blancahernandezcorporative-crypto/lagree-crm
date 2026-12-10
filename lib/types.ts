// Fila de la vista v_contact_metrics (atributos calculados, nunca tecleados)
export type ContactMetrics = {
  contact_id: number;
  first_name: string | null;
  last_name: string | null;
  email_norm: string | null;
  phone_norm: string | null;
  instagram: string | null;
  lifecycle_stage: "lead" | "cafe_only" | "active_pack" | "lapsed";
  consent_email: boolean;
  consent_whatsapp: boolean;
  consent_source: string | null;
  consent_date: string | null;
  can_email: boolean;
  can_whatsapp: boolean;
  first_seen_at: string | null;
  last_interaction_at: string | null;
  last_class_at: string | null;
  last_cafe_at: string | null;
  classes_attended: number;
  classes_last_30d: number;
  cafe_visits: number;
  spend_packs: number;
  spend_cafe: number;
  spend_total: number;
  trial_requested_at: string | null;
  days_since_last_interaction: number | null;
  active_pack_remaining: number | null;
  active_pack_expires_at: string | null;
  packs_bought: number;
  preferred_hour: number | null;
  sources: string | null;
  acquisition_source: string | null;
};

export const STAGE_LABEL: Record<string, string> = {
  lead: "Lead (pidió prueba)",
  cafe_only: "Solo cafetería",
  active_pack: "Bono activo",
  lapsed: "Inactiva (bono caducado)",
};

export const SOURCE_LABEL: Record<string, string> = {
  bookings: "App · reservas",
  packs: "App · bonos",
  cafe: "Caja cafetería",
  trial: "Formulario prueba",
};

export const fullName = (c: { first_name: string | null; last_name: string | null }) =>
  [c.first_name, c.last_name].filter(Boolean).join(" ") || "(sin nombre)";
