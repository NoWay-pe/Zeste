-- Imitation de pg_net et de Vault pour tests/party/inactifs.test.mjs : les requêtes sont rangées dans net.calls au lieu de partir,
-- et le test écrit lui-même les réponses dans net._http_response.
create schema if not exists net;
create table if not exists net.calls (id bigserial primary key, method text, url text, body jsonb, headers jsonb);
create table if not exists net._http_response (id bigint primary key, status_code int, content text, created timestamptz default now());
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 2000)
returns bigint language sql as $$ insert into net.calls (method, url, body, headers) values ('POST', url, body, headers) returning id $$;
create or replace function net.http_delete(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 2000)
returns bigint language sql as $$ insert into net.calls (method, url, headers) values ('DELETE', url, headers) returning id $$;
create or replace function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 2000)
returns bigint language sql as $$ insert into net.calls (method, url, headers) values ('GET', url, headers) returning id $$;
create schema if not exists vault;
create table if not exists vault.decrypted_secrets (name text primary key, decrypted_secret text);
