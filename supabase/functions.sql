-- =====================================================================
-- Lagree CRM · normalisation, identity resolution, metrics and segments
--
-- Runs AFTER schema.sql. Safe to run again at any time (everything is
-- "create or replace").
--
-- Pieces:
--   1. Normalisation: pure functions. If a value cannot be used they return
--      NULL; they never guess or correct.
--   2. v_source_identity: the four sources read with normalised values.
--      The source_* tables are never modified.
--   3. resolve_identities(): the 6-pass identity rule. Idempotent: it only
--      processes rows that do not have a link in contact_source_link yet.
--   4. build_facts(): interactions and packs built from the links.
--   5. refresh_lifecycle(): each contact's stage, computed, never typed.
--   6. Metric and data-quality views.
--   7. Segments as rules (JSON), with consent ALWAYS applied.
--   8. Manual merge from the review queue, keeping the dead identifier.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. NORMALISATION
-- ---------------------------------------------------------------------

-- Email: trim spaces and lower-case. If it does not look like an email, NULL.
-- Decision: dots and "+tags" are NOT removed (that is only valid for Gmail, and
-- joining two different emails without evidence is merging blind).
create or replace function norm_email(raw text) returns text
language sql immutable as $$
  select case when e ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then e end
  from (select lower(btrim(coalesce(raw, ''))) as e) t
$$;

-- Spanish mobile: keep the digits, accept a 34 or 0034 prefix and require
-- 9 digits starting with 6 or 7. Result: +34XXXXXXXXX. Otherwise NULL.
create or replace function norm_phone(raw text) returns text
language sql immutable as $$
  select case when d ~ '^(0034|34)?[67][0-9]{8}$' then '+34' || right(d, 9) end
  from (select regexp_replace(coalesce(raw, ''), '[^0-9]', '', 'g') as d) t
$$;

-- Name FOR COMPARISON ONLY: lower-case, no accents, no double spaces.
-- If it contains digits (someone typed the mobile in the name field), NULL.
-- The original name is kept for display.
create or replace function norm_name(raw text) returns text
language sql immutable as $$
  select case when n = '' or n ~ '[0-9]' then null else n end
  from (
    select regexp_replace(
             lower(translate(btrim(coalesce(raw, '')),
                   'ÁÉÍÓÚÜÑÀÈÌÒÙÇáéíóúüñàèìòùç',
                   'AEIOUUNAEIOUCaeiouunaeiouc')),
             '\s+', ' ', 'g') as n
  ) t
$$;

-- Display name: clean spaces and initial capitals. NULL if it contains digits.
create or replace function display_name(raw text) returns text
language sql immutable as $$
  select case when n = '' or n ~ '[0-9]' then null else initcap(lower(n)) end
  from (select regexp_replace(btrim(coalesce(raw, '')), '\s+', ' ', 'g') as n) t
$$;

-- Dates: each source uses a different format. Exactly these four are accepted;
-- anything else (or an impossible date such as 31/02) returns NULL.
--   dd/mm/yyyy HH:MM  ·  dd/mm/yyyy  ·  yyyy-mm-dd  ·  yyyy-mm-dd HH:MM:SS
-- Times are read as Madrid local time.
create or replace function parse_ts(raw text) returns timestamptz
language plpgsql stable as $$
declare
  s text := btrim(coalesce(raw, ''));
  m text[];
begin
  m := regexp_match(s, '^(\d{2})/(\d{2})/(\d{4})(?: (\d{2}):(\d{2}))?$');
  if m is not null then
    return make_timestamp(m[3]::int, m[2]::int, m[1]::int,
                          coalesce(m[4], '0')::int, coalesce(m[5], '0')::int, 0)
           at time zone 'Europe/Madrid';
  end if;
  m := regexp_match(s, '^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}):(\d{2}))?$');
  if m is not null then
    return make_timestamp(m[1]::int, m[2]::int, m[3]::int,
                          coalesce(m[4], '0')::int, coalesce(m[5], '0')::int,
                          coalesce(m[6], '0')::int)
           at time zone 'Europe/Madrid';
  end if;
  return null;
exception when others then
  return null;
end $$;

-- Yes / no written in many ways (Spanish and English). Anything unrecognised is
-- NULL (unknown), and unknown consent NEVER counts as yes.
create or replace function parse_bool(raw text) returns boolean
language sql immutable as $$
  select case
    when v in ('sí', 'si', 'true', '1', 'yes', 's', 'y') then true
    when v in ('no', 'false', '0', 'n') then false
  end
  from (select lower(btrim(coalesce(raw, ''))) as v) t
$$;

-- Amounts: accepts a decimal comma or point. If it is not a number, NULL.
create or replace function parse_num(raw text) returns numeric
language sql immutable as $$
  select case when v ~ '^-?[0-9]+(\.[0-9]+)?$' then v::numeric end
  from (select replace(btrim(coalesce(raw, '')), ',', '.') as v) t
$$;


-- ---------------------------------------------------------------------
-- 1b. REFERENCE DATE
-- ---------------------------------------------------------------------
-- The data is a fixed (invented) snapshot up to 09/12/2026. If metrics used the
-- real clock, every passing day would expire packs and change the numbers with
-- no new data arriving. So "today" is the date of the latest recorded
-- interaction: numbers are reproducible, and it moves forward with new data.
create or replace function crm_now() returns timestamptz
language sql stable as $$
  select coalesce((select max(occurred_at) from interaction where occurred_at <= now()), now())
$$;

create or replace function crm_today() returns date
language sql stable as $$ select (crm_now() at time zone 'Europe/Madrid')::date $$;


-- ---------------------------------------------------------------------
-- 2. THE SOURCES, NORMALISED (without touching the original tables)
-- ---------------------------------------------------------------------

create or replace view v_source_identity as
  select 'bookings'::text as source_name, booking_id as source_row_id,
         parse_ts(class_time) as occurred_at,
         norm_email(email) as email_norm, norm_phone(mobile) as phone_norm,
         name as name_raw, norm_name(name) as name_norm, null::text as instagram,
         null::boolean as consent
  from source_bookings
  union all
  select 'packs', purchase_id, parse_ts(purchased_at),
         norm_email(email), norm_phone(mobile),
         name, norm_name(name), null, parse_bool(marketing_ok)
  from source_packs
  union all
  select 'cafe', ticket_id, parse_ts(sold_at),
         null, norm_phone(mobile),
         null, null, null, null          -- the till records neither name nor email
  from source_cafe
  union all
  select 'trial', request_id, parse_ts(requested_at),
         norm_email(email), norm_phone(mobile),
         name, norm_name(name), nullif(btrim(instagram), ''), parse_bool(marketing_ok)
  from source_trial;

-- How many values become NULL when normalised, per source and field (findings, not errors)
create or replace view v_normalization_nulls as
  select 'bookings' as source_name,
         count(*) as rows_total,
         count(*) filter (where nullif(btrim(email), '') is not null and norm_email(email) is null) as email_unusable,
         count(*) filter (where nullif(btrim(email), '') is null) as email_empty,
         count(*) filter (where nullif(btrim(mobile), '') is not null and norm_phone(mobile) is null) as phone_unusable,
         count(*) filter (where nullif(btrim(mobile), '') is null) as phone_empty,
         count(*) filter (where norm_name(name) is null) as name_unusable,
         count(*) filter (where parse_ts(class_time) is null) as date_unusable
  from source_bookings
  union all
  select 'packs', count(*),
         count(*) filter (where nullif(btrim(email), '') is not null and norm_email(email) is null),
         count(*) filter (where nullif(btrim(email), '') is null),
         count(*) filter (where nullif(btrim(mobile), '') is not null and norm_phone(mobile) is null),
         count(*) filter (where nullif(btrim(mobile), '') is null),
         count(*) filter (where norm_name(name) is null),
         count(*) filter (where parse_ts(purchased_at) is null)
  from source_packs
  union all
  select 'cafe', count(*), 0, count(*),
         count(*) filter (where nullif(btrim(mobile), '') is not null and norm_phone(mobile) is null),
         count(*) filter (where nullif(btrim(mobile), '') is null),
         count(*),
         count(*) filter (where parse_ts(sold_at) is null)
  from source_cafe
  union all
  select 'trial', count(*),
         count(*) filter (where nullif(btrim(email), '') is not null and norm_email(email) is null),
         count(*) filter (where nullif(btrim(email), '') is null),
         count(*) filter (where nullif(btrim(mobile), '') is not null and norm_phone(mobile) is null),
         count(*) filter (where nullif(btrim(mobile), '') is null),
         count(*) filter (where norm_name(name) is null),
         count(*) filter (where parse_ts(requested_at) is null)
  from source_trial;


-- ---------------------------------------------------------------------
-- 3. IDENTITY RESOLUTION
-- ---------------------------------------------------------------------

-- Extra column so a manual merge is reversible: if a link was moved to another
-- contact by a merge, this records which contact it came from.
alter table contact_source_link add column if not exists merged_from bigint references contact(contact_id);

-- Which source the displayed name came from. The booking-app name (typed by the
-- client when signing up) is more reliable than the trial-form name, which often
-- arrives in capitals and without accents.
alter table contact add column if not exists name_source text;

create or replace function _name_rank(p_source text) returns int
language sql immutable as $$
  select case p_source when 'packs' then 1 when 'bookings' then 2 when 'trial' then 3 else 9 end
$$;

-- Creates a new contact from a source row.
drop function if exists _create_contact(text, text, text, text, text);
create or replace function _create_contact(p_source text, p_email text, p_phone text, p_name_raw text,
                                           p_name_norm text, p_ig text)
returns bigint language plpgsql as $$
declare
  v_id bigint;
  v_disp text := display_name(p_name_raw);
begin
  insert into contact (email_norm, phone_norm, first_name, last_name, name_norm, instagram, name_source)
  values (p_email, p_phone,
          split_part(v_disp, ' ', 1),
          nullif(substr(v_disp, length(split_part(v_disp, ' ', 1)) + 2), ''),
          p_name_norm, p_ig, case when v_disp is not null then p_source end)
  returning contact_id into v_id;
  return v_id;
end $$;

-- Links a source row to a contact and fills in any data the contact is missing.
-- It never overwrites a value the contact already has.
create or replace function _link_row(p_source text, p_row text, p_contact bigint,
                                     p_method text, p_score numeric, p_flag boolean,
                                     p_email text, p_phone text, p_name_raw text,
                                     p_name_norm text, p_ig text,
                                     p_consent boolean, p_at timestamptz)
returns void language plpgsql as $$
declare
  v_disp text := display_name(p_name_raw);
begin
  insert into contact_source_link (contact_id, source_name, source_row_id, match_method, match_score, flagged)
  values (p_contact, p_source, p_row, p_method, p_score, p_flag);

  update contact set
    email_norm = coalesce(email_norm, p_email),
    phone_norm = coalesce(phone_norm, p_phone),
    name_norm  = coalesce(name_norm, p_name_norm),
    instagram  = coalesce(instagram, p_ig)
  where contact_id = p_contact;

  -- Display name: replaced only if it comes from a more reliable source (app > form).
  if v_disp is not null then
    update contact set
      first_name  = split_part(v_disp, ' ', 1),
      last_name   = nullif(substr(v_disp, length(split_part(v_disp, ' ', 1)) + 2), ''),
      name_source = p_source
    where contact_id = p_contact
      and (name_source is null or _name_rank(p_source) < _name_rank(name_source));
  end if;

  -- Consent: the most recent explicit statement wins (app or form).
  -- The café never gives consent (p_consent arrives as NULL).
  if p_consent is not null then
    update contact set
      consent_email    = p_consent,
      consent_whatsapp = p_consent,
      consent_source   = p_source,
      consent_date     = (p_at at time zone 'Europe/Madrid')::date
    where contact_id = p_contact
      and (consent_date is null or consent_date <= (p_at at time zone 'Europe/Madrid')::date);
  end if;
end $$;

-- The rule, in passes from the strongest signal to the weakest.
-- Each row is processed only once (if it already has a link it is skipped: idempotency).
-- Rows are read in date order, so the oldest contact is the one that survives.
--
--   P1  same email and same mobile (or one of them has no mobile) ... merge
--   P2  same mobile and one of them has no email ..................... merge
--   P3  same mobile, different emails ................................ merge and FLAG
--   P4  same email, different mobiles ................................ do NOT merge -> review
--   P5  only the name matches ........................................ do NOT merge -> review
--   P6  nothing matches .............................................. new contact
--   --  row with no email, no mobile and no name (anonymous ticket) .. unresolved
create or replace function resolve_identities()
returns table (step text, rows_processed int)
language plpgsql as $$
declare
  r record;
  v_id bigint;
  v_other bigint;
  v_cnt int;
  k1 int := 0; k2 int := 0; k3 int := 0; k4 int := 0; k5 int := 0; k6 int := 0; ku int := 0;
begin
  for r in
    select s.*
    from v_source_identity s
    where not exists (select 1 from contact_source_link l
                      where l.source_name = s.source_name and l.source_row_id = s.source_row_id)
    order by s.occurred_at nulls last, s.source_name, s.source_row_id
  loop
    v_id := null;

    -- No identifier at all: there is no way to know who it is.
    if r.email_norm is null and r.phone_norm is null and r.name_norm is null then
      ku := ku + 1;
      continue;
    end if;

    -- P1 · same email and compatible mobile
    if r.email_norm is not null then
      if r.phone_norm is not null then
        select contact_id into v_id from contact
         where merged_into is null and email_norm = r.email_norm and phone_norm = r.phone_norm
         order by contact_id limit 1;
        if v_id is null then
          select contact_id into v_id from contact
           where merged_into is null and email_norm = r.email_norm and phone_norm is null
           order by contact_id limit 1;
        end if;
      else
        -- The row has no mobile: merge only if that email belongs to ONE single contact.
        -- If there are several (shared email) it is ambiguous, and we do not pick blindly.
        select count(*) into v_cnt from contact where merged_into is null and email_norm = r.email_norm;
        if v_cnt = 1 then
          select contact_id into v_id from contact where merged_into is null and email_norm = r.email_norm;
        end if;
      end if;
      if v_id is not null then
        perform _link_row(r.source_name, r.source_row_id, v_id, 'p1_email', 1.0, false,
                          r.email_norm, r.phone_norm, r.name_raw, r.name_norm, r.instagram,
                          r.consent, r.occurred_at);
        k1 := k1 + 1;
        continue;
      end if;
    end if;

    if r.phone_norm is not null then
      -- P2 · same mobile, and one of the two has no email (no contradiction)
      select contact_id into v_id from contact
       where merged_into is null and phone_norm = r.phone_norm
         and (email_norm is null or r.email_norm is null)
       order by contact_id limit 1;
      if v_id is not null then
        perform _link_row(r.source_name, r.source_row_id, v_id, 'p2_phone', 0.95, false,
                          r.email_norm, r.phone_norm, r.name_raw, r.name_norm, r.instagram,
                          r.consent, r.occurred_at);
        k2 := k2 + 1;
        continue;
      end if;

      -- P3 · same mobile, different emails: a mobile almost always belongs to one
      -- person, so it is merged, but flagged so it can be reviewed.
      select contact_id into v_id from contact
       where merged_into is null and phone_norm = r.phone_norm
       order by contact_id limit 1;
      if v_id is not null then
        perform _link_row(r.source_name, r.source_row_id, v_id, 'p3_phone_diff_email', 0.8, true,
                          r.email_norm, r.phone_norm, r.name_raw, r.name_norm, r.instagram,
                          r.consent, r.occurred_at);
        k3 := k3 + 1;
        continue;
      end if;
    end if;

    -- From here on there is NO automatic merge: a new contact is created.
    v_id := _create_contact(r.source_name, r.email_norm, r.phone_norm, r.name_raw, r.name_norm, r.instagram);

    -- P4 · same email as another contact but a different mobile: emails are often
    -- shared (couples, families). Not merged; sent to review.
    v_other := null;
    if r.email_norm is not null then
      select contact_id into v_other from contact
       where merged_into is null and email_norm = r.email_norm and contact_id <> v_id
       order by contact_id limit 1;
    end if;
    if v_other is not null then
      insert into review_queue (contact_id_a, contact_id_b, reason)
      values (v_other, v_id, 'p4_same_email_diff_phone') on conflict do nothing;
      perform _link_row(r.source_name, r.source_row_id, v_id, 'p4_new_pending_review', null, false,
                        null, null, r.name_raw, r.name_norm, r.instagram, r.consent, r.occurred_at);
      k4 := k4 + 1;
      continue;
    end if;

    -- P5 · only the name matches. Names repeat: merging on name would join
    -- strangers. Not merged; sent to review.
    if r.name_norm is not null then
      select contact_id into v_other from contact
       where merged_into is null and name_norm = r.name_norm and contact_id <> v_id
       order by contact_id limit 1;
    end if;
    if v_other is not null then
      insert into review_queue (contact_id_a, contact_id_b, reason)
      values (v_other, v_id, 'p5_same_name') on conflict do nothing;
      perform _link_row(r.source_name, r.source_row_id, v_id, 'p5_new_pending_review', null, false,
                        null, null, r.name_raw, r.name_norm, r.instagram, r.consent, r.occurred_at);
      k5 := k5 + 1;
      continue;
    end if;

    -- P6 · nothing matches: a new person.
    perform _link_row(r.source_name, r.source_row_id, v_id, 'p6_new', null, false,
                      null, null, r.name_raw, r.name_norm, r.instagram, r.consent, r.occurred_at);
    k6 := k6 + 1;
  end loop;

  perform build_facts();
  perform refresh_lifecycle();

  return query values
    ('P1 same email', k1), ('P2 same mobile, no conflicting email', k2),
    ('P3 same mobile, different emails (flagged)', k3),
    ('P4 same email, different mobile (to review)', k4),
    ('P5 only the name matches (to review)', k5),
    ('P6 new contact', k6), ('Unresolved (no identifier at all)', ku);
end $$;


-- ---------------------------------------------------------------------
-- 4. INTERACTIONS AND PACKS (built from the links; idempotent)
-- ---------------------------------------------------------------------

create or replace function build_facts() returns void
language plpgsql as $$
begin
  -- Class bookings
  insert into interaction (contact_id, occurred_at, type, amount_eur, source_name, source_row_id)
  select l.contact_id, parse_ts(b.class_time),
         case lower(btrim(b.status)) when 'attended' then 'class_attended'
                                     when 'no_show' then 'class_no_show'
                                     else 'class_cancelled' end,
         null, 'bookings', b.booking_id
  from source_bookings b
  join contact_source_link l on l.source_name = 'bookings' and l.source_row_id = b.booking_id
  where parse_ts(b.class_time) is not null
  on conflict do nothing;

  -- Pack purchases
  insert into interaction (contact_id, occurred_at, type, amount_eur, source_name, source_row_id)
  select l.contact_id, parse_ts(p.purchased_at), 'pack_purchase', parse_num(p.price_eur), 'packs', p.purchase_id
  from source_packs p
  join contact_source_link l on l.source_name = 'packs' and l.source_row_id = p.purchase_id
  where parse_ts(p.purchased_at) is not null
  on conflict do nothing;

  insert into pack (contact_id, source_purchase_id, pack_type, classes_included, price_eur, purchased_at, expires_at)
  select l.contact_id, p.purchase_id, p.pack_type, parse_num(p.classes_included)::int, parse_num(p.price_eur),
         (parse_ts(p.purchased_at) at time zone 'Europe/Madrid')::date,
         (parse_ts(p.expires_at) at time zone 'Europe/Madrid')::date
  from source_packs p
  join contact_source_link l on l.source_name = 'packs' and l.source_row_id = p.purchase_id
  where parse_num(p.classes_included) is not null and parse_ts(p.purchased_at) is not null
    and parse_ts(p.expires_at) is not null
  on conflict do nothing;

  -- Café tickets
  insert into interaction (contact_id, occurred_at, type, amount_eur, source_name, source_row_id)
  select l.contact_id, parse_ts(c.sold_at), 'cafe_purchase', parse_num(c.amount_eur), 'cafe', c.ticket_id
  from source_cafe c
  join contact_source_link l on l.source_name = 'cafe' and l.source_row_id = c.ticket_id
  where parse_ts(c.sold_at) is not null
  on conflict do nothing;

  -- Trial class: the request and, if they came, the attendance
  insert into interaction (contact_id, occurred_at, type, amount_eur, source_name, source_row_id)
  select l.contact_id, parse_ts(t.requested_at), 'trial_request', null, 'trial', t.request_id
  from source_trial t
  join contact_source_link l on l.source_name = 'trial' and l.source_row_id = t.request_id
  where parse_ts(t.requested_at) is not null
  on conflict do nothing;

  insert into interaction (contact_id, occurred_at, type, amount_eur, source_name, source_row_id)
  select l.contact_id, parse_ts(t.trial_date), 'trial_attended', null, 'trial', t.request_id
  from source_trial t
  join contact_source_link l on l.source_name = 'trial' and l.source_row_id = t.request_id
  where parse_bool(t.attended) is true and parse_ts(t.trial_date) is not null
  on conflict do nothing;
end $$;


-- ---------------------------------------------------------------------
-- 5. STATUS OF EACH PACK AND STAGE OF EACH CONTACT
-- ---------------------------------------------------------------------

-- Classes left: computed, never stored. Attendance and no-shows use up a class;
-- cancellations do not.
create or replace view v_pack_status as
  select p.pack_id, p.contact_id, p.source_purchase_id, p.pack_type, p.classes_included,
         p.price_eur, p.purchased_at, p.expires_at,
         coalesce(u.used, 0) as classes_used,
         greatest(p.classes_included - coalesce(u.used, 0), 0) as classes_remaining,
         (p.expires_at >= crm_today() and p.classes_included - coalesce(u.used, 0) > 0) as is_active
  from pack p
  left join (
    select b.pack_purchase_id, count(*) as used
    from source_bookings b
    where lower(btrim(b.status)) in ('attended', 'no_show')
    group by b.pack_purchase_id
  ) u on u.pack_purchase_id = p.source_purchase_id;

-- Stages:  active_pack > lapsed > lead > cafe_only
--   active_pack  has a valid pack with classes left
--   lapsed       bought packs, but none is still valid
--   lead         requested a trial class and has not bought
--   cafe_only    only buys at the café
create or replace function refresh_lifecycle() returns void
language sql as $$
  update contact c set lifecycle_stage = s.stage
  from (
    select c2.contact_id,
      case
        when exists (select 1 from v_pack_status ps where ps.contact_id = c2.contact_id and ps.is_active) then 'active_pack'
        when exists (select 1 from pack p where p.contact_id = c2.contact_id) then 'lapsed'
        when exists (select 1 from interaction i where i.contact_id = c2.contact_id and i.type = 'trial_request') then 'lead'
        when exists (select 1 from interaction i where i.contact_id = c2.contact_id and i.type = 'cafe_purchase') then 'cafe_only'
        else 'lead'
      end as stage
    from contact c2
    where c2.merged_into is null
  ) s
  where c.contact_id = s.contact_id and c.lifecycle_stage is distinct from s.stage;
$$;


-- ---------------------------------------------------------------------
-- 6. PER-CONTACT METRICS AND DATA QUALITY
-- ---------------------------------------------------------------------

-- Computed attributes (never typed). Live contacts only (not merged away).
create or replace view v_contact_metrics as
  select c.contact_id, c.first_name, c.last_name, c.email_norm, c.phone_norm, c.instagram,
         c.lifecycle_stage, c.consent_email, c.consent_whatsapp, c.consent_source, c.consent_date,
         c.created_at,
         (c.consent_email and c.email_norm is not null) as can_email,
         (c.consent_whatsapp and c.phone_norm is not null) as can_whatsapp,
         i.first_seen_at, i.last_interaction_at, i.last_class_at, i.last_cafe_at,
         coalesce(i.classes_attended, 0) as classes_attended,
         coalesce(i.classes_last_30d, 0) as classes_last_30d,
         coalesce(i.cafe_visits, 0) as cafe_visits,
         coalesce(i.spend_packs, 0) as spend_packs,
         coalesce(i.spend_cafe, 0) as spend_cafe,
         coalesce(i.spend_packs, 0) + coalesce(i.spend_cafe, 0) as spend_total,
         i.trial_requested_at,
         (crm_today() - (i.last_interaction_at at time zone 'Europe/Madrid')::date) as days_since_last_interaction,
         ap.classes_remaining as active_pack_remaining,
         ap.expires_at as active_pack_expires_at,
         (select count(*) from pack p where p.contact_id = c.contact_id) as packs_bought,
         ph.preferred_hour,
         src.sources,
         src.acquisition_source
  from contact c
  left join lateral (
    select min(occurred_at) as first_seen_at,
           max(occurred_at) as last_interaction_at,
           max(occurred_at) filter (where type = 'class_attended') as last_class_at,
           max(occurred_at) filter (where type = 'cafe_purchase') as last_cafe_at,
           count(*) filter (where type = 'class_attended') as classes_attended,
           count(*) filter (where type = 'class_attended' and occurred_at >= crm_now() - interval '30 days') as classes_last_30d,
           count(*) filter (where type = 'cafe_purchase') as cafe_visits,
           sum(amount_eur) filter (where type = 'pack_purchase') as spend_packs,
           sum(amount_eur) filter (where type = 'cafe_purchase') as spend_cafe,
           min(occurred_at) filter (where type = 'trial_request') as trial_requested_at
    from interaction i where i.contact_id = c.contact_id
  ) i on true
  left join lateral (
    select ps.classes_remaining, ps.expires_at
    from v_pack_status ps where ps.contact_id = c.contact_id and ps.is_active
    order by ps.expires_at desc limit 1
  ) ap on true
  left join lateral (
    select extract(hour from i2.occurred_at at time zone 'Europe/Madrid')::int as preferred_hour
    from interaction i2
    where i2.contact_id = c.contact_id and i2.type = 'class_attended'
    group by 1 order by count(*) desc, 1 limit 1
  ) ph on true
  left join lateral (
    select string_agg(distinct l.source_name, ', ' order by l.source_name) as sources,
           (array_agg(s.source_name order by s.occurred_at nulls last))[1] as acquisition_source
    from contact_source_link l
    join v_source_identity s on s.source_name = l.source_name and s.source_row_id = l.source_row_id
    where l.contact_id = c.contact_id
  ) src on true
  where c.merged_into is null;

-- The six numbers of the quality panel, each with its denominator.
create or replace view v_data_quality as
  with m as (select * from v_contact_metrics),
  src as (
    select (select count(*) from source_bookings) + (select count(*) from source_packs)
         + (select count(*) from source_cafe) + (select count(*) from source_trial) as source_rows
  ),
  -- What each system believes are "its customers", added up, with no CRM:
  -- app accounts (distinct email), distinct mobiles at the till, trial requests.
  naive as (
    select
      (select count(distinct coalesce(norm_email(email), norm_phone(mobile))) from (
          select email, mobile from source_bookings union select email, mobile from source_packs) a)
      + (select count(distinct norm_phone(mobile)) from source_cafe where norm_phone(mobile) is not null)
      + (select count(*) from source_trial) as naive_customers
  )
  select
    (select count(*) from m) as contacts_total,
    (select count(*) from m where email_norm is not null) as with_usable_email,
    (select count(*) from m where consent_email or consent_whatsapp) as with_consent,
    (select naive_customers from naive) as naive_customers,
    (select naive_customers from naive) - (select count(*) from m) as duplicates_merged,
    (select source_rows from src) as source_rows_total,
    (select source_rows from src) - (select count(*) from contact_source_link) as source_rows_unresolved,
    (select count(*) from m where last_interaction_at is null
                              or last_interaction_at < crm_now() - interval '24 months') as stale_24m,
    (select count(*) from m where not can_email and not can_whatsapp) as reachable_no_channel,
    (select count(*) from review_queue where status = 'pending') as pending_review,
    (select count(distinct contact_id) from contact_source_link where flagged) as flagged_contacts;

-- Count per pass (what the rule did with each row)
create or replace view v_resolution_summary as
  select match_method, count(*) as source_rows, count(distinct contact_id) as contacts
  from contact_source_link group by match_method order by match_method;


-- ---------------------------------------------------------------------
-- 7. SEGMENTS AS RULES
-- ---------------------------------------------------------------------
-- criteria (JSON), all optional and combinable (logical AND):
--   lifecycle               ["lead","active_pack",...]
--   trial_no_purchase_days  requested a trial more than N days ago and never bought a pack
--   max_classes_remaining   valid pack with N classes or fewer left
--   inactive_days           no interaction in the last N days
--   active_within_days      some interaction in the last N days
--   min_spend               total spend (classes + café) of at least N EUR
--   cafe_never_class        buys at the café and has never taken a class
--   acquisition_source      "bookings" | "packs" | "cafe" | "trial"
--   exclude_pending_review  leave out anyone with a possible duplicate not yet reviewed
--   holdout                 "exclude" (without the control group) | "only" (control group only)
--                           control group = fixed 20%: contact_id % 5 = 0
--   channel                 "email" | "whatsapp" | "any" (default "any")
--
-- CONSENT IS NOT AN OPTIONAL CRITERION: it is applied here, at the bottom of the
-- query, and there is no way to remove it from the interface.
create or replace function segment_members(criteria jsonb)
returns setof v_contact_metrics
language sql stable as $$
  select m.*
  from v_contact_metrics m
  where (criteria->'lifecycle' is null or jsonb_array_length(criteria->'lifecycle') = 0
         or m.lifecycle_stage in (select jsonb_array_elements_text(criteria->'lifecycle')))
    and (criteria->>'trial_no_purchase_days' is null
         or (m.trial_requested_at < crm_now() - make_interval(days => (criteria->>'trial_no_purchase_days')::int)
             and m.packs_bought = 0))
    and (criteria->>'max_classes_remaining' is null
         or m.active_pack_remaining <= (criteria->>'max_classes_remaining')::int)
    and (criteria->>'inactive_days' is null
         or m.last_interaction_at < crm_now() - make_interval(days => (criteria->>'inactive_days')::int))
    and (criteria->>'active_within_days' is null
         or m.last_interaction_at >= crm_now() - make_interval(days => (criteria->>'active_within_days')::int))
    and (criteria->>'min_spend' is null or m.spend_total >= (criteria->>'min_spend')::numeric)
    and (coalesce((criteria->>'cafe_never_class')::boolean, false) = false
         or (m.cafe_visits > 0 and m.classes_attended = 0))
    and (criteria->>'acquisition_source' is null or m.acquisition_source = criteria->>'acquisition_source')
    and (coalesce((criteria->>'exclude_pending_review')::boolean, false) = false
         or not exists (select 1 from review_queue r where r.status = 'pending'
                        and m.contact_id in (r.contact_id_a, r.contact_id_b)))
    and (criteria->>'holdout' is null
         or (criteria->>'holdout' = 'exclude' and m.contact_id % 5 <> 0)
         or (criteria->>'holdout' = 'only' and m.contact_id % 5 = 0))
    -- Consent and channel: always, at the bottom.
    and case coalesce(criteria->>'channel', 'any')
          when 'email' then m.can_email
          when 'whatsapp' then m.can_whatsapp
          else (m.can_email or m.can_whatsapp)
        end
$$;

create or replace function segment_count(criteria jsonb) returns bigint
language sql stable as $$ select count(*) from segment_members(criteria) $$;


-- ---------------------------------------------------------------------
-- 8. MANUAL MERGE (from the review queue)
-- ---------------------------------------------------------------------
-- The oldest contact survives. The other one is NOT deleted: merged_into points to
-- the survivor, so anything referencing the old number still resolves. Moved links
-- record in merged_from where they came from.
create or replace function merge_contacts(p_a bigint, p_b bigint) returns bigint
language plpgsql as $$
declare
  v_keep bigint := least(p_a, p_b);
  v_drop bigint := greatest(p_a, p_b);
begin
  if v_keep = v_drop then return v_keep; end if;
  update contact_source_link set merged_from = contact_id, contact_id = v_keep where contact_id = v_drop;
  update interaction set contact_id = v_keep where contact_id = v_drop;
  update pack set contact_id = v_keep where contact_id = v_drop;
  update contact k set
    email_norm  = coalesce(k.email_norm, d.email_norm),
    phone_norm  = coalesce(k.phone_norm, d.phone_norm),
    instagram   = coalesce(k.instagram, d.instagram),
    first_name  = case when _name_rank(d.name_source) < _name_rank(k.name_source) then d.first_name else k.first_name end,
    last_name   = case when _name_rank(d.name_source) < _name_rank(k.name_source) then d.last_name else k.last_name end,
    name_source = case when _name_rank(d.name_source) < _name_rank(k.name_source) then d.name_source else k.name_source end
  from contact d where k.contact_id = v_keep and d.contact_id = v_drop;
  update contact set merged_into = v_keep where contact_id = v_drop;
  update review_queue set status = 'merged'
   where (contact_id_a = p_a and contact_id_b = p_b) or (contact_id_a = p_b and contact_id_b = p_a);
  perform refresh_lifecycle();
  return v_keep;
end $$;

create or replace function reject_review(p_review_id bigint) returns void
language sql as $$ update review_queue set status = 'rejected' where review_id = p_review_id $$;

-- Rebuild everything from the sources. The source_* tables are never touched, so
-- everything else (contacts, links, interactions, packs, reviews) can be deleted and
-- recomputed. The same data gives exactly the same contact_ids (the counter is reset
-- and rows are always read in the same order). Saved segments are kept: they are
-- rules, not lists.
-- security definer: resetting the counters (restart identity) requires owning the
-- sequences, so it runs with the rights of the function's creator. Only the server
-- (service_role) can call it: the public has no permission.
create or replace function reset_crm()
returns table (step text, rows_processed int)
language plpgsql security definer set search_path = public as $$
begin
  truncate contact_source_link, review_queue, interaction, pack, contact restart identity cascade;
  return query select * from resolve_identities();
end $$;


-- ---------------------------------------------------------------------
-- 9. PERMISSIONS
-- ---------------------------------------------------------------------
-- Nobody with the public key can run these functions. The app calls them from the
-- server with the secret key.
do $$
declare f text;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    for f in select p.oid::regprocedure::text from pg_proc p
             join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public'
               and p.proname in ('resolve_identities', 'build_facts', 'refresh_lifecycle',
                                 'merge_contacts', 'reject_review', 'reset_crm', 'segment_members', 'segment_count',
                                 '_create_contact', '_link_row')
    loop
      execute format('revoke execute on function %s from public, anon, authenticated', f);
    end loop;
  end if;
end $$;
