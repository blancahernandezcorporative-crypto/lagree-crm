-- =====================================================================
-- Lagree CRM · esquema de base de datos
-- Estudio de Lagree con cafetería de especialidad (datos 100 % inventados)
--
-- Tres tipos de tabla:
--   1. Fuentes en bruto (source_*): tal cual llegan, todo en texto, nunca se limpian.
--   2. Núcleo: contact (una fila por persona), contact_source_link (qué fila de
--      origen se resolvió en qué persona y con qué regla), interaction, segment.
--   3. Capa de negocio: pack (bonos de clases).
--
-- Decisiones de diseño:
--   - contact_id lo genera el CRM. Ni el email ni el móvil son clave primaria.
--   - email_norm NO es único: una pareja puede compartir email (pasada 4 de la
--     regla de identidad: mismo email y distinto móvil = no se fusiona).
--   - La idempotencia se garantiza con UNIQUE (source_name, source_row_id) en
--     contact_source_link: cada fila de origen se asigna como mucho una vez.
--   - merged_into conserva los identificadores "muertos" tras una fusión.
--   - RLS activado sin políticas: la clave pública no puede leer nada. La app
--     solo lee desde el servidor con la clave secreta.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. FUENTES EN BRUTO
-- ---------------------------------------------------------------------

-- App de reservas: cada reserva de clase
create table source_bookings (
  booking_id        text primary key,
  name              text,
  email             text,
  mobile            text,
  class_time        text,   -- tal cual llega (formato de fecha sin normalizar)
  machine           text,
  status            text,   -- attended / no_show / cancelled
  pack_purchase_id  text,   -- bono con el que se pagó
  loaded_at         timestamptz not null default now()
);

-- App de reservas: cada compra de bono
create table source_packs (
  purchase_id       text primary key,
  name              text,
  email             text,
  mobile            text,
  pack_type         text,   -- 5 / 10 / 20 clases
  classes_included  text,
  price_eur         text,
  purchased_at      text,
  expires_at        text,
  marketing_ok      text,   -- casilla de consentimiento al registrarse en la app
  loaded_at         timestamptz not null default now()
);

-- Caja de la cafetería: cada ticket. Sin email. Móvil opcional (para puntos).
create table source_cafe (
  ticket_id         text primary key,
  sold_at           text,
  products          text,
  amount_eur        text,
  mobile            text,
  loaded_at         timestamptz not null default now()
);

-- Formulario web / Instagram de clase de prueba
create table source_trial (
  request_id        text primary key,
  name              text,
  email             text,
  instagram         text,
  mobile            text,
  requested_at      text,
  trial_date        text,
  attended          text,
  marketing_ok      text,
  loaded_at         timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 2. NÚCLEO
-- ---------------------------------------------------------------------

-- Una fila por persona (cliente o lead). El registro único.
create table contact (
  contact_id        bigserial primary key,
  email_norm        text,             -- email normalizado; NO único (emails compartidos)
  phone_norm        text,             -- móvil normalizado (+34XXXXXXXXX)
  first_name        text,
  last_name         text,
  name_norm         text,             -- solo para comparar: minúsculas, sin acentos
  instagram         text,
  lifecycle_stage   text not null default 'lead'
                    check (lifecycle_stage in ('lead', 'cafe_only', 'active_pack', 'lapsed')),
  consent_email     boolean not null default false,
  consent_whatsapp  boolean not null default false,
  consent_source    text,             -- de dónde viene el consentimiento (app / trial)
  consent_date      date,
  merged_into       bigint references contact(contact_id),  -- identificador muerto -> superviviente
  created_at        timestamptz not null default now()
);

create index contact_email_norm_idx on contact (email_norm);
create index contact_phone_norm_idx on contact (phone_norm);
create index contact_merged_into_idx on contact (merged_into);

-- Qué fila de origen se resolvió en qué persona, y con qué regla.
-- Las fuentes nunca apuntan a contact directamente: siempre a través de aquí.
create table contact_source_link (
  link_id           bigserial primary key,
  contact_id        bigint not null references contact(contact_id),
  source_name       text not null
                    check (source_name in ('bookings', 'packs', 'cafe', 'trial')),
  source_row_id     text not null,
  match_method      text not null,    -- p1_email_phone, p2_phone_only, p3_phone_diff_email, p6_new
  match_score       numeric,
  flagged           boolean not null default false,   -- pasada 3: fusionado pero marcado
  created_at        timestamptz not null default now(),
  unique (source_name, source_row_id)                 -- idempotencia
);

-- Posibles duplicados que NO se fusionan (pasadas 4 y 5): quedan para revisión humana.
create table review_queue (
  review_id         bigserial primary key,
  contact_id_a      bigint not null references contact(contact_id),
  contact_id_b      bigint not null references contact(contact_id),
  reason            text not null,    -- p4_same_email_diff_phone, p5_same_name
  status            text not null default 'pending'
                    check (status in ('pending', 'merged', 'rejected')),
  created_at        timestamptz not null default now(),
  unique (contact_id_a, contact_id_b, reason)
);

-- Todo lo que hizo cada persona, de todas las fuentes.
create table interaction (
  interaction_id    bigserial primary key,
  contact_id        bigint not null references contact(contact_id),
  occurred_at       timestamptz not null,
  type              text not null
                    check (type in ('class_attended', 'class_no_show', 'class_cancelled',
                                    'pack_purchase', 'cafe_purchase', 'trial_request', 'trial_attended')),
  amount_eur        numeric,
  source_name       text not null,
  source_row_id     text not null,
  unique (source_name, source_row_id, type)           -- idempotencia
);

create index interaction_contact_idx on interaction (contact_id, occurred_at desc);

-- Audiencias guardadas como REGLA (JSON), nunca como lista de filas.
create table segment (
  segment_id        bigserial primary key,
  name              text not null,
  description       text,
  criteria          jsonb not null,
  created_at        timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 3. CAPA DE NEGOCIO
-- ---------------------------------------------------------------------

-- Cada bono de cada persona. Las clases restantes NO se guardan: se calculan
-- (classes_included - clases asistidas con ese bono).
create table pack (
  pack_id             bigserial primary key,
  contact_id          bigint not null references contact(contact_id),
  source_purchase_id  text not null unique,
  pack_type           text,
  classes_included    int not null,
  price_eur           numeric,
  purchased_at        date not null,
  expires_at          date not null
);

create index pack_contact_idx on pack (contact_id);


-- ---------------------------------------------------------------------
-- 4. SEGURIDAD
-- ---------------------------------------------------------------------
-- RLS activado y sin políticas: con la clave pública no se lee nada.
-- La app solo consulta desde el servidor con la clave secreta.

alter table source_bookings      enable row level security;
alter table source_packs         enable row level security;
alter table source_cafe          enable row level security;
alter table source_trial         enable row level security;
alter table contact              enable row level security;
alter table contact_source_link  enable row level security;
alter table review_queue         enable row level security;
alter table interaction          enable row level security;
alter table segment              enable row level security;
alter table pack                 enable row level security;
