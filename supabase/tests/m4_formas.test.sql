-- Testes da escolha das formas de pagamento (M4). Rodar com: npm test (supabase test db).
-- Cenário: loja 1 com dono, gerente e caixa; loja 2 com dono.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Auxiliares (iguais aos dos outros módulos)
-- ---------------------------------------------------------------------------
create schema testes;

create function testes.entrar(p_usuario uuid, p_tenant uuid default null)
returns void language plpgsql as $$
declare v_email text;
begin
  perform set_config('role', 'postgres', true);
  select email into v_email from auth.users where id = p_usuario;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_usuario, 'role', 'authenticated', 'tenant_id', p_tenant, 'email', v_email
  )::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function testes.anonimo() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

create function testes.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create table testes.ctx (chave text primary key, valor text);
grant usage on schema testes to authenticated, anon;
grant select, insert, update on testes.ctx to authenticated, anon;
create function testes.v(p text) returns uuid language sql stable as $$ select valor::uuid from testes.ctx where chave = p $$;
create function testes.t(p text) returns text language sql stable as $$ select valor from testes.ctx where chave = p $$;
grant execute on all functions in schema testes to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'dono1@loja1.com', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'gerente1@loja1.com', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'caixa1@loja1.com', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'dono2@loja2.com', 'authenticated', 'authenticated');
insert into testes.ctx values
  ('dono1', '00000000-0000-0000-0000-0000000000a1'),
  ('gerente1', '00000000-0000-0000-0000-0000000000a2'),
  ('caixa1', '00000000-0000-0000-0000-0000000000a3'),
  ('dono2', '00000000-0000-0000-0000-0000000000b1');

do $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.admin_criar_tenant('Perfumaria Um', 'dono1@loja1.com');
  insert into testes.ctx values ('t1', r ->> 'tenant_id'), ('tok1', r ->> 'token');
  r := public.admin_criar_tenant('Perfumaria Dois', 'dono2@loja2.com');
  insert into testes.ctx values ('t2', r ->> 'tenant_id'), ('tok2', r ->> 'token');
end $$;

select testes.entrar(testes.v('dono1'));
select public.aceitar_convite(testes.t('tok1'));
select testes.entrar(testes.v('dono2'));
select public.aceitar_convite(testes.t('tok2'));
select testes.sair();

insert into testes.ctx select 'l1', id::text from public.lojas where tenant_id = testes.v('t1');
insert into public.usuarios_loja (tenant_id, loja_id, usuario_id, email, papel) values
  (testes.v('t1'), testes.v('l1'), testes.v('gerente1'), 'gerente1@loja1.com', 'gerente'),
  (testes.v('t1'), testes.v('l1'), testes.v('caixa1'), 'caixa1@loja1.com', 'caixa');


insert into testes.ctx select tipo, id::text from public.formas_pagamento where tenant_id = testes.v('t1');
insert into testes.ctx select 'fiado2', id::text from public.formas_pagamento where tenant_id = testes.v('t2') and tipo = 'fiado';
create function testes.ativa(p text) returns boolean language sql stable as $$ select ativa from public.formas_pagamento where id = testes.v(p) $$;
grant execute on all functions in schema testes to authenticated, anon;

select is(testes.ativa('fiado'), false, 'loja nasce com o fiado desligado');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.ativar_forma_pagamento(testes.v('fiado'), true) $$, '42501', null, 'gerente não escolhe as formas');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$ select public.ativar_forma_pagamento(testes.v('fiado'), true) $$, '42501', null, 'caixa não escolhe as formas');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok($$ select public.ativar_forma_pagamento(testes.v('fiado'), true) $$, 'dono liga o fiado');
select testes.sair();
select is(testes.ativa('fiado'), true, 'fiado ligado');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok($$ select public.ativar_forma_pagamento(testes.v('credito'), false) $$, 'dono desliga o cartão de crédito');
select throws_ok($$ select public.ativar_forma_pagamento(testes.v('credito_loja'), false) $$, 'P0001',
  'O crédito da loja é usado nas trocas e fica sempre ligado.', 'crédito da loja fica sempre ligado');
select public.ativar_forma_pagamento(testes.v('debito'), false);
select public.ativar_forma_pagamento(testes.v('pix'), false);
select throws_ok($$ select public.ativar_forma_pagamento(testes.v('dinheiro'), false) $$, 'P0001',
  'Deixe pelo menos uma forma para receber (dinheiro, Pix ou cartão).', 'não desliga a última forma de receber');
select lives_ok($$ select public.ativar_forma_pagamento(testes.v('pix'), true) $$, 'religa o Pix');
select lives_ok($$ select public.ativar_forma_pagamento(testes.v('dinheiro'), false) $$, 'com o Pix ligado, desliga o dinheiro');

select testes.entrar(testes.v('dono2'), testes.v('t2'));
select throws_ok($$ select public.ativar_forma_pagamento(testes.v('fiado'), true) $$, 'P0001', 'Forma de pagamento não encontrada.',
  'outra loja não mexe nas formas daqui');
select testes.sair();
select is(testes.ativa('fiado2'), false, 'o fiado da outra loja continua desligado');
select testes.anonimo();
select throws_ok($$ select public.ativar_forma_pagamento(testes.v('fiado'), false) $$, '42501', null, 'sem login não chama');

select * from finish();
rollback;
