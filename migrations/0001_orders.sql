create sequence order_number_seq start with 104;

create table "order" (
  id text primary key,
  customer_id text not null references "user"(id),
  end_customer_name text not null,
  status text not null default 'novo' check (status in ('novo', 'preparo', 'pronto', 'entregue')),
  total numeric(10,2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table order_item (
  id serial primary key,
  order_id text not null references "order"(id) on delete cascade,
  flavor_id text not null,
  size_id text not null,
  qty integer not null,
  unit_price numeric(10,2) not null
);

create index order_customer_id_idx on "order"(customer_id);
create index order_created_at_idx on "order"(created_at);
create index order_item_order_id_idx on order_item(order_id);
