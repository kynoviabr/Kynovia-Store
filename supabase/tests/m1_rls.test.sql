-- Testes de RLS e regras do M1. Rodar com: npm test (supabase test db).
-- Cenário: duas lojas (T1 e T2). Cada teste entra como um usuário com o token
-- que o hook geraria e confere o que ele consegue ler e alterar.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Auxiliares de teste
-- ---------------------------------------------------------------------------
create schema testes;

-- Simula a sessão de um usuário: papel authenticated e claims do token.
create function testes.entrar(p_usuario uuid, p_tenant uuid default null)
returns void language plpgsql as $$
declare v_email text;
begin
  perform set_config('role', 'postgres', true);
  select email into v_email from auth.users where id = p_usuario;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_usuario,
    'role', 'authenticated',
    'tenant_id', p_tenant,
    'email', v_email
  )::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function testes.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema testes to authenticated, anon;
grant execute on all functions in schema testes to authenticated, anon;

-- Guarda ids e tokens entre os passos.
create table testes.ctx (chave text primary key, valor text);
grant select, insert on testes.ctx to authenticated, anon;
create function testes.v(p text) returns uuid language sql stable as $$ select valor::uuid from testes.ctx where chave = p $$;
create function testes.t(p text) returns text language sql stable as $$ select valor from testes.ctx where chave = p $$;
grant execute on all functions in schema testes to authenticated, anon;

-- Usuários
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'dono1@loja1.com', 'authenticated', 'authenticated', '{"full_name":"Dono Um"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'caixa1@loja1.com', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-0000-0000-0000000000a3', 'dono1b@loja1.com', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-0000-0000-0000000000b1', 'dono2@loja2.com', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-0000-0000-0000000000c1', 'semconvite@x.com', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-0000-0000-0000000000c2', 'outro@x.com', 'authenticated', 'authenticated', '{}');

insert into testes.ctx values
  ('dono1', '00000000-0000-0000-0000-0000000000a1'),
  ('caixa1', '00000000-0000-0000-0000-0000000000a2'),
  ('dono1b', '00000000-0000-0000-0000-0000000000a3'),
  ('dono2', '00000000-0000-0000-0000-0000000000b1'),
  ('semconvite', '00000000-0000-0000-0000-0000000000c1'),
  ('outro', '00000000-0000-0000-0000-0000000000c2');

-- ---------------------------------------------------------------------------
-- Criação das lojas pelo fluxo real: tenant + convite de dono + aceite
-- ---------------------------------------------------------------------------
do $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.admin_criar_tenant('Perfumaria Um', 'dono1@loja1.com');
  insert into testes.ctx values ('t1', r ->> 'tenant_id'), ('tok_dono1', r ->> 'token');
  r := public.admin_criar_tenant('Perfumaria Dois', 'dono2@loja2.com');
  insert into testes.ctx values ('t2', r ->> 'tenant_id'), ('tok_dono2', r ->> 'token');
end $$;

select testes.entrar(testes.v('dono1'));
select is((public.aceitar_convite(testes.t('tok_dono1')) ->> 'ok')::boolean, true, 'dono 1 aceita o convite e cria a loja');
select testes.sair();
select testes.entrar(testes.v('dono2'));
select is((public.aceitar_convite(testes.t('tok_dono2')) ->> 'ok')::boolean, true, 'dono 2 aceita o convite e cria a loja');
select testes.sair();

insert into testes.ctx select 'l1', id::text from public.lojas where tenant_id = testes.v('t1');
insert into testes.ctx select 'l2', id::text from public.lojas where tenant_id = testes.v('t2');

select is((select estado from public.lojas where id = testes.v('l1')), 'configurando', 'loja nasce em configurando');
select ok((select count(*) from public.categorias_despesa where loja_id = testes.v('l1')) > 0, 'categorias de despesa provisionadas');
select ok((select count(*) from public.formas_pagamento where loja_id = testes.v('l1')) > 0, 'formas de pagamento provisionadas');

-- ---------------------------------------------------------------------------
-- Hook do token
-- ---------------------------------------------------------------------------
select is(
  plataforma.custom_access_token_hook(jsonb_build_object('user_id', testes.v('dono1'), 'claims', '{"role":"authenticated"}'::jsonb)) -> 'claims' ->> 'tenant_id',
  testes.t('t1'), 'hook coloca o tenant_id do dono 1');
select is(
  plataforma.custom_access_token_hook(jsonb_build_object('user_id', testes.v('dono1'), 'claims', '{"role":"authenticated"}'::jsonb)) -> 'claims' ->> 'papel',
  'dono', 'hook coloca o papel');
select ok(
  not (plataforma.custom_access_token_hook(jsonb_build_object('user_id', testes.v('semconvite'), 'claims', '{"role":"authenticated","tenant_id":"forjado"}'::jsonb)) -> 'claims' ? 'tenant_id'),
  'hook remove tenant_id de quem não tem vínculo');

-- ---------------------------------------------------------------------------
-- Isolamento entre tenants
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select results_eq('select id from public.lojas', array[testes.v('l1')], 'dono 1 lê só a própria loja');
select is_empty(format('select 1 from public.lojas where id = %L', testes.v('l2')), 'dono 1 não lê a loja 2 pelo id');
select is((select count(*)::int from public.usuarios_loja where tenant_id <> testes.v('t1')), 0, 'dono 1 não lê equipe de outro tenant');
select is((select count(*)::int from public.categorias_despesa where tenant_id <> testes.v('t1')), 0, 'dono 1 não lê categorias de outro tenant');
select is((select count(*)::int from public.formas_pagamento where tenant_id <> testes.v('t1')), 0, 'dono 1 não lê formas de pagamento de outro tenant');
select is((select count(*)::int from plataforma.tenants), 1, 'dono 1 lê só o próprio tenant');
select is((select count(*)::int from plataforma.auditoria), 0, 'dono não lê a auditoria');

-- Escrita em outro tenant
update public.lojas set nome = 'Invadida' where id = testes.v('l2');
select throws_ok(
  format('insert into public.categorias_despesa (tenant_id, loja_id, nome) values (%L, %L, %L)', testes.v('t2'), testes.v('l2'), 'Invasão'),
  '42501', null, 'dono 1 não insere categoria na loja 2');
delete from public.formas_pagamento where tenant_id = testes.v('t2');
select testes.sair();
select is((select nome from public.lojas where id = testes.v('l2')), 'Perfumaria Dois', 'update na loja 2 não teve efeito');
select ok((select count(*) from public.formas_pagamento where tenant_id = testes.v('t2')) = 5, 'delete na loja 2 não teve efeito');

-- Token forjado: claim tenant_id de outro tenant sem vínculo
select testes.entrar(testes.v('dono1'), testes.v('t2'));
select is((select count(*)::int from public.lojas), 0, 'token com tenant forjado não lê nada');
select is((select count(*)::int from public.categorias_despesa), 0, 'token forjado não lê categorias');
select testes.sair();

-- Usuário sem convite
select testes.entrar(testes.v('semconvite'));
select is((select count(*)::int from public.lojas), 0, 'usuário sem convite não lê lojas');
select is((select count(*)::int from public.convites_loja), 0, 'usuário sem convite não lê convites');
select testes.sair();

-- Anônimo
set local role anon;
select throws_ok('select 1 from public.lojas', '42501', null, 'anônimo não acessa lojas');
select throws_ok('select 1 from public.convites_loja', '42501', null, 'anônimo não acessa convites');
reset role;

-- Token do convite nunca é legível
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok('select token_hash from plataforma.convites', '42501', null, 'token_hash não é legível pelo app');
select testes.sair();

-- ---------------------------------------------------------------------------
-- Convites
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono1'), testes.v('t1'));
insert into testes.ctx select 'tok_caixa1_v1', public.convidar('caixa1@loja1.com', 'caixa') ->> 'token';
select testes.sair();

-- Reenvio invalida o anterior
select testes.entrar(testes.v('dono1'), testes.v('t1'));
insert into testes.ctx select 'tok_caixa1_v2', public.reenviar_convite((select id from public.convites_loja where email = 'caixa1@loja1.com' and estado = 'pendente')) ->> 'token';
select is((select count(*)::int from public.convites_loja where email = 'caixa1@loja1.com' and estado = 'pendente'), 1, 'só um convite pendente após o reenvio');
select testes.sair();

-- E-mail diferente é recusado
select testes.entrar(testes.v('outro'));
select is(public.aceitar_convite(testes.t('tok_caixa1_v2')) ->> 'motivo', 'email_diferente', 'convite com e-mail diferente é recusado');
select testes.sair();

-- Token antigo não vale
select testes.entrar(testes.v('caixa1'));
select is(public.aceitar_convite(testes.t('tok_caixa1_v1')) ->> 'motivo', 'cancelado', 'token antigo deixa de valer após reenvio');
select is((public.aceitar_convite(testes.t('tok_caixa1_v2')) ->> 'ok')::boolean, true, 'caixa aceita o convite atual');
select testes.sair();

-- Convite expirado
select testes.entrar(testes.v('dono1'), testes.v('t1'));
insert into testes.ctx select 'tok_dono1b', public.convidar('dono1b@loja1.com', 'dono') ->> 'token';
select testes.sair();
update plataforma.convites set expira_em = now() - interval '1 minute' where email = 'dono1b@loja1.com';
select testes.entrar(testes.v('dono1b'));
select is(public.aceitar_convite(testes.t('tok_dono1b')) ->> 'motivo', 'expirado', 'convite expirado não entra');
select is((public.pedir_novo_convite(testes.t('tok_dono1b')) ->> 'ok')::boolean, true, 'quem tem convite expirado pede um novo');
select testes.sair();

-- Caixa: sem permissão de dono
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$select public.convidar('x@x.com', 'caixa')$$, '42501', null, 'caixa não convida');
select is((select count(*)::int from public.convites_loja), 0, 'caixa não lê convites');
update public.lojas set nome = 'Mudada pelo caixa' where id = testes.v('l1');
select throws_ok(
  format('insert into public.formas_pagamento (tenant_id, loja_id, nome, tipo) values (%L, %L, %L, %L)', testes.v('t1'), testes.v('l1'), 'Vale', 'outro'),
  '42501', null, 'caixa não cria forma de pagamento');
select throws_ok('update public.lojas set estado = ''ativo''', '42501', null, 'ninguém muda o estado da loja direto');
select testes.sair();
select is((select nome from public.lojas where id = testes.v('l1')), 'Perfumaria Um', 'caixa não edita a loja');

-- ---------------------------------------------------------------------------
-- Papéis e remoção
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok(
  format('select public.remover_usuario(%L)', (select id from public.usuarios_loja where usuario_id = testes.v('dono1'))),
  'P0001', 'Você não pode remover a si mesmo.', 'dono não remove a si mesmo');
select throws_ok(
  format('select public.trocar_papel(%L, %L)', (select id from public.usuarios_loja where usuario_id = testes.v('dono1')), 'gerente'),
  'P0001', 'A loja precisa ter pelo menos um dono.', 'a loja não fica sem dono');
select lives_ok(
  format('select public.remover_usuario(%L)', (select id from public.usuarios_loja where usuario_id = testes.v('caixa1'))),
  'dono remove o caixa');
select testes.sair();

-- O caixa removido, ainda com o token antigo, perde o acesso na hora
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select count(*)::int from public.lojas), 0, 'usuário removido não lê mais a loja');
select testes.sair();
select ok(
  not (plataforma.custom_access_token_hook(jsonb_build_object('user_id', testes.v('caixa1'), 'claims', '{"role":"authenticated"}'::jsonb)) -> 'claims' ? 'tenant_id'),
  'no próximo acesso o token do removido sai sem tenant');

-- Ativação exige checklist completo
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((public.checklist_ativacao() ->> 'caixa')::boolean, false, 'checklist acusa falta de caixa');
select throws_ok('select public.ativar_loja()', 'P0001', 'Ainda faltam itens do checklist.', 'loja não ativa sem checklist');
select testes.sair();

-- ---------------------------------------------------------------------------
-- Área da equipe Kynovia
-- ---------------------------------------------------------------------------
-- admin1: na lista e com Google do domínio. admin2: na lista, mas só com e-mail e senha.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000d1', 'admin@kynovia.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d2', 'semgoogle@kynovia.test', 'authenticated', 'authenticated');
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) values
  ('google-admin1', '00000000-0000-0000-0000-0000000000d1', '{"email":"admin@kynovia.test","sub":"google-admin1"}', 'google', now(), now(), now());
insert into plataforma.configuracoes (chave, valor) values ('dominio_admin', 'kynovia.test')
  on conflict (chave) do update set valor = excluded.valor;
insert into plataforma.admins_kynovia (usuario_id) values
  ('00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000d2');
insert into testes.ctx values
  ('admin1', '00000000-0000-0000-0000-0000000000d1'),
  ('admin2', '00000000-0000-0000-0000-0000000000d2');

select is(
  plataforma.custom_access_token_hook(jsonb_build_object('user_id', testes.v('admin1'), 'claims', '{"role":"authenticated"}'::jsonb)) -> 'claims' ->> 'papel_plataforma',
  'admin_kynovia', 'hook marca o admin Kynovia com Google do domínio');
select ok(
  not (plataforma.custom_access_token_hook(jsonb_build_object('user_id', testes.v('admin2'), 'claims', '{"role":"authenticated"}'::jsonb)) -> 'claims' ? 'papel_plataforma'),
  'admin sem login Google do domínio não ganha o papel de plataforma');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok('select * from public.admin_listar_tenants()', '42501', null, 'dono não lista as lojas da plataforma');
select throws_ok($$select public.admin_criar_tenant('X', 'x@x.com')$$, '42501', null, 'dono não cria loja');
select testes.sair();

select testes.entrar(testes.v('admin2'));
select throws_ok('select * from public.admin_listar_tenants()', '42501', null, 'admin sem Google do domínio não lista as lojas');
select testes.sair();

select testes.entrar(testes.v('admin1'));
select is(
  (select estado_loja from public.admin_listar_tenants() where tenant_id = testes.v('t1')),
  'configurando', 'admin vê o estado da loja');
select is((select count(*)::int from public.lojas), 0, 'admin não lê dados de negócio das lojas');
select throws_ok(
  format('select public.admin_reenviar_convite_dono(%L)', testes.v('t1')),
  'P0001', null, 'não reenvia convite de dono para loja que já tem dono');
insert into testes.ctx select 't3', public.admin_criar_tenant('Perfumaria Três', 'dono3@loja3.com') ->> 'tenant_id';
select is(
  (select estado_loja from public.admin_listar_tenants() where tenant_id = testes.v('t3')),
  'aguardando_dono', 'loja nova aparece aguardando o dono');
select lives_ok(format('select public.admin_reenviar_convite_dono(%L)', testes.v('t3')), 'admin reenvia o convite do dono');
select testes.sair();
select is(
  (select count(*)::int from plataforma.convites where tenant_id = testes.v('t3') and aceito_em is null and cancelado_em is null),
  1, 'reenvio deixa só um convite de dono valendo');

select * from finish();
rollback;
