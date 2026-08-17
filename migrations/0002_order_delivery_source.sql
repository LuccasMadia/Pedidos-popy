alter table "order"
  add column source text not null default 'site' check (source in ('site', 'manual')),
  add column delivery_zip_code text not null default '',
  add column delivery_street text not null default '',
  add column delivery_number text not null default '',
  add column delivery_neighborhood text not null default '',
  add column delivery_city text not null default '',
  add column delivery_state text not null default '';
