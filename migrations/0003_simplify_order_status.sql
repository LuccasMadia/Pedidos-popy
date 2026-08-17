alter table "order" drop constraint order_status_check;

update "order" set status = 'pendente' where status = 'novo';
update "order" set status = 'producao' where status in ('preparo', 'pronto', 'entregue');

alter table "order" alter column status set default 'pendente';
alter table "order" add constraint order_status_check check (status in ('pendente', 'producao'));
