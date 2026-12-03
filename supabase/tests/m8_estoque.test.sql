-- Testes dos relatórios de estoque (M8). Rodar com: npm test (supabase test db).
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


select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.salvar_produto('{"nome": "Perfume Azul", "tipo": "perfume", "genero": "feminino", "variacoes": [{"codigo": "A1", "preco_venda": "100", "custo": "40"}]}'::jsonb);
select public.salvar_produto('{"nome": "Sabonete Rosa", "tipo": "corpo", "variacoes": [{"codigo": "B1", "preco_venda": "20", "custo": "10"}]}'::jsonb);
select public.salvar_produto('{"nome": "Colônia Verde", "tipo": "perfume", "genero": "masculino", "variacoes": [{"codigo": "C1", "preco_venda": "200", "custo": "100"}]}'::jsonb);
insert into testes.ctx values ('dep', public.salvar_local('{"nome": "Depósito"}'::jsonb)::text);
select testes.sair();
insert into testes.ctx select 'v' || codigo, id::text from public.variacoes where tenant_id = testes.v('t1');
insert into testes.ctx select 'p' || v.codigo, v.produto_id::text from public.variacoes v where v.tenant_id = testes.v('t1');
insert into testes.ctx select 'loja', id::text from public.locais_estoque where tenant_id = testes.v('t1') and vende;
insert into testes.ctx select 'dinheiro', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'dinheiro';
create function testes.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function testes.linha(r jsonb, p_codigo text, p_local text default null) returns jsonb language sql as $$
  select e from jsonb_array_elements(r) e where e ->> 'codigo' = p_codigo and (p_local is null or e ->> 'local_id' = p_local) $$;
grant execute on all functions in schema testes to authenticated, anon;

-- Estoque: A1 10 e B1 10 na loja (contagem); C1 5 no depósito e +2 A1 na loja (entradas).
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.importar_contagem_inicial(testes.v('loja'), '[
  {"linha": 2, "codigo": "A1", "quantidade": "10"},
  {"linha": 3, "codigo": "B1", "quantidade": "10"}]'::jsonb, true);
select public.registrar_entrada(jsonb_build_object('id', gen_random_uuid(), 'local_id', testes.v('dep'), 'fornecedor', 'Distribuidora X',
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC1'), 'quantidade', '5', 'custo', '100'))));
select public.registrar_entrada(jsonb_build_object('id', gen_random_uuid(), 'local_id', testes.v('loja'), 'fornecedor', 'Fornecedor Y',
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA1'), 'quantidade', '2', 'custo', '40'))));
select public.definir_minimo(testes.v('vA1'), 5);
select public.definir_minimo(testes.v('vC1'), 2);
-- Tudo o que entrou foi há 10 dias; as vendas são de hoje.
select testes.sair();
update public.movimentos set quando = quando - interval '10 days' where tenant_id = testes.v('t1');

-- Vendas de hoje: A1 × 6 e B1 × 2.
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA1'), 'quantidade', 6), jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 2)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '640'))));

-- ---------------------------------------------------------------------------
-- Valor em estoque
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
insert into testes.ctx values ('ve', public.relatorio_valor_estoque()::text);
select is(jsonb_array_length(testes.t('ve')::jsonb), 3, 'três tamanhos com saldo');
select is((testes.linha(testes.t('ve')::jsonb, 'A1') ->> 'saldo')::int, 6, 'saldo de hoje');
select is((select sum((e ->> 'saldo')::numeric * (e ->> 'custo')::numeric) from jsonb_array_elements(testes.t('ve')::jsonb) e), 820.00,
  'valor ao custo: 6 × 40 + 8 × 10 + 5 × 100');
select is((select sum((e ->> 'saldo')::numeric * (e ->> 'preco')::numeric) from jsonb_array_elements(testes.t('ve')::jsonb) e), 1760.00,
  'valor a preço de venda');
select is(testes.linha(testes.t('ve')::jsonb, 'C1') ->> 'local', 'Depósito', 'mostra o local');
select is(testes.linha(testes.t('ve')::jsonb, 'C1') ->> 'fornecedor', 'Distribuidora X', 'último fornecedor');
select is(jsonb_array_length(public.relatorio_valor_estoque(jsonb_build_object('local', testes.v('dep')))), 1, 'filtro por local');
select is(public.relatorio_valor_estoque('{"fornecedor": "distribuidora x"}') -> 0 ->> 'codigo', 'C1', 'filtro por fornecedor, sem diferença de maiúscula');
select is(jsonb_array_length(public.relatorio_valor_estoque('{"tipo": "corpo"}')), 1, 'filtro por tipo');

-- ---------------------------------------------------------------------------
-- Giro
-- ---------------------------------------------------------------------------
insert into testes.ctx values ('giro', public.relatorio_giro(testes.hoje(), testes.hoje())::text);
select is((testes.linha(testes.t('giro')::jsonb, 'A1') ->> 'vendido')::int, 6, 'vendido no período');
select is((testes.linha(testes.t('giro')::jsonb, 'A1') ->> 'saldo_ini')::int, 12, 'saldo no início do período');
select is((testes.linha(testes.t('giro')::jsonb, 'A1') ->> 'saldo_fim')::int, 6, 'saldo no fim do período');
select is(round((testes.linha(testes.t('giro')::jsonb, 'A1') ->> 'vendido')::numeric
  / (((testes.linha(testes.t('giro')::jsonb, 'A1') ->> 'saldo_ini')::numeric + (testes.linha(testes.t('giro')::jsonb, 'A1') ->> 'saldo_fim')::numeric) / 2), 2),
  0.67, 'giro = vendido ÷ estoque médio (6 ÷ 9)');
select is((testes.linha(testes.t('giro')::jsonb, 'C1') ->> 'vendido')::int, 0, 'sem venda, giro zero');
insert into testes.ctx values ('giro_ontem', public.relatorio_giro(testes.hoje() - 1, testes.hoje() - 1)::text);
select is((testes.linha(testes.t('giro_ontem')::jsonb, 'A1') ->> 'saldo_fim')::int, 12, 'saldo no fim de ontem desconta a venda de hoje');
select is((testes.linha(testes.t('giro_ontem')::jsonb, 'A1') ->> 'vendido')::int, 0, 'ontem não vendeu');
select throws_ok($$ select public.relatorio_giro(testes.hoje(), testes.hoje() - 1) $$, 'P0001', 'Período inválido.', 'período invertido');

-- ---------------------------------------------------------------------------
-- Recompra
-- ---------------------------------------------------------------------------
insert into testes.ctx values ('rc', public.sugestao_recompra(30, 30)::text);
select is(jsonb_array_length(testes.t('rc')::jsonb), 2, 'perfume e colônia para repor; o sabonete está coberto');
select is((testes.linha(testes.t('rc')::jsonb, 'A1') ->> 'comprar')::int, 5, '30 dias: venda de 6 + mínimo 5 − saldo 6 = 5');
select is((testes.linha(public.sugestao_recompra(45, 30), 'A1') ->> 'comprar')::int, 8, '45 dias sugere mais: 9 + 5 − 6 = 8');
select is((testes.linha(testes.t('rc')::jsonb, 'C1') ->> 'transferir')::int, 2, 'depósito tem saldo: transferir antes de comprar');
select is((testes.linha(testes.t('rc')::jsonb, 'C1') ->> 'comprar')::int, 0, 'nada a comprar da colônia');
select is((testes.linha(testes.t('rc')::jsonb, 'A1') ->> 'ultimo_custo')::numeric, 40.00, 'último custo');
select is((testes.linha(testes.t('rc')::jsonb, 'A1') ->> 'cobertura_atual')::int, 30, 'cobertura atual: 6 un. a 0,2 por dia');
select is(jsonb_array_length(public.sugestao_recompra(30, 30, '{"fornecedor": "Distribuidora X"}')), 1, 'filtro por fornecedor');
select is(public.fornecedores_loja(), array['Distribuidora X', 'Fornecedor Y'], 'fornecedores da loja');
select testes.sair();
delete from public.entradas_itens where variacao_id = testes.v('vA1');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is((testes.linha(public.sugestao_recompra(30, 30), 'A1') ->> 'ultimo_custo')::numeric, 40.00, 'sem entrada, estima pelo custo médio');

-- ---------------------------------------------------------------------------
-- Permissões e isolamento
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$ select public.relatorio_valor_estoque() $$, '42501', null, 'caixa não vê valor em estoque');
select throws_ok($$ select public.relatorio_giro(testes.hoje(), testes.hoje()) $$, '42501', null, 'caixa não vê giro');
select throws_ok($$ select public.sugestao_recompra() $$, '42501', null, 'caixa não vê recompra');
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is(public.relatorio_valor_estoque(), '[]'::jsonb, 'outra loja não vê o estoque');
select is(public.relatorio_giro(testes.hoje(), testes.hoje()), '[]'::jsonb, 'outra loja não vê o giro');
select is(public.sugestao_recompra(), '[]'::jsonb, 'outra loja não vê a recompra');
select is(public.fornecedores_loja(), '{}'::text[], 'outra loja não vê os fornecedores');
select testes.anonimo();
select throws_ok($$ select public.relatorio_valor_estoque() $$, '42501', null, 'sem login não chama');

select * from finish();
rollback;
