-- Compares what the identity rule did with the ground truth
-- (data/ground_truth/row_to_person.csv). For checking only: the app does not use it.
-- Local use:  psql -d crm -f scripts/verify_resolution.sql
drop table if exists gt;
create temp table gt (source_name text, source_row_id text, true_person_id text, person_group text);
\copy gt from 'data/ground_truth/row_to_person.csv' csv header
create temp table gt_u as select distinct * from gt;   -- removes exact duplicates

-- For each live contact, how many real people are behind it
create temp table c_p as
  select coalesce(c.merged_into, l.contact_id) as contact_id, g.true_person_id, g.person_group
  from contact_source_link l
  join contact c on c.contact_id = l.contact_id
  join gt_u g on g.source_name = l.source_name and g.source_row_id = l.source_row_id
  where g.true_person_id is not null;

\echo '== Wrong merges: contacts that mix different people (must be 0)'
select contact_id, string_agg(distinct true_person_id, ', ') as people
from c_p group by contact_id having count(distinct true_person_id) > 1;

\echo '== People split across several contacts (missing merges)'
select person_group, count(*) as people_split
from (select true_person_id, max(person_group) as person_group
      from c_p group by true_person_id having count(distinct contact_id) > 1) x
group by person_group order by 1;

\echo '== Summary'
select (select count(distinct true_person_id) from c_p) as real_identifiable_people,
       (select count(*) from contact where merged_into is null) as contacts_in_crm,
       (select count(*) from gt_u where true_person_id is null) as anonymous_source_tickets;
