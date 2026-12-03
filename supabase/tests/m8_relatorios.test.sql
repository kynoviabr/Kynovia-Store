-- Testes dos relatórios de venda (M8). Rodar com: npm test (supabase test db).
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
select public.salvar_produto('{"nome": "Sabonete Rosa", "tipo": "corpo", "variacoes": [{"codigo": "B1", "preco_venda": "20"}]}'::jsonb);
select public.salvar_produto('{"nome": "Colônia Verde", "tipo": "perfume", "genero": "masculino", "variacoes": [{"codigo": "C1", "preco_venda": "200", "custo": "100"}]}'::jsonb);
select testes.sair();
insert into testes.ctx select 'v' || codigo, id::text from public.variacoes where tenant_id = testes.v('t1');
insert into testes.ctx select 'p' || v.codigo, v.produto_id::text from public.variacoes v where v.tenant_id = testes.v('t1');
insert into testes.ctx select 'loja', id::text from public.locais_estoque where tenant_id = testes.v('t1');
insert into testes.ctx select 'dinheiro', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'dinheiro';
create function testes.vender(p_itens text[]) returns uuid language plpgsql as $$
declare v_itens jsonb := '[]'; v_total numeric := 0; c text;
begin
  foreach c in array p_itens loop
    v_itens := v_itens || jsonb_build_object('variacao_id', testes.v('v' || c), 'quantidade', 1);
    v_total := v_total + (select preco_venda from public.variacoes where id = testes.v('v' || c));
  end loop;
  return (public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'itens', v_itens,
    'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', v_total::text)))) ->> 'id')::uuid;
end $$;
create function testes.linha(r jsonb, p_codigo text) returns jsonb language sql as $$
  select e from jsonb_array_elements(r) e where e ->> 'codigo' = p_codigo $$;
create function testes.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function testes.rel(p_codigo text, p_campo text) returns numeric language sql as $$
  select (testes.linha(testes.t('rel')::jsonb, p_codigo) ->> p_campo)::numeric $$;
grant execute on all functions in schema testes to authenticated, anon;

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.importar_contagem_inicial(testes.v('loja'), '[
  {"linha": 2, "codigo": "A1", "quantidade": "10"},
  {"linha": 3, "codigo": "B1", "quantidade": "10"},
  {"linha": 4, "codigo": "C1", "quantidade": "3"}]'::jsonb, true);

-- Vendas: A+B, A+B, A sozinho; uma venda cancelada de A não conta; 1 A devolvido.
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
select testes.vender(array['A1', 'B1']);
select testes.vender(array['A1', 'B1']);
insert into testes.ctx values ('v3', testes.vender(array['A1'])::text);
insert into testes.ctx values ('vc', testes.vender(array['A1', 'B1'])::text);
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.cancelar_venda(testes.v('vc'), 'Teste de cancelamento');
select public.registrar_devolucao(jsonb_build_object('id', gen_random_uuid(), 'venda_id', testes.v('v3'),
  'destino', 'reembolso', 'forma_reembolso', testes.v('dinheiro'),
  'itens', jsonb_build_array(jsonb_build_object('item_id', (select id from public.vendas_itens where venda_id = testes.v('v3')),
    'quantidade', 1, 'estado', 'lacrado'))));

-- ---------------------------------------------------------------------------
-- Vendas, margem e markup
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
insert into testes.ctx values ('rel', public.relatorio_vendas(testes.hoje(), testes.hoje())::text);
select is(jsonb_array_length(testes.t('rel')::jsonb), 2, 'dois produtos vendidos');
select is(testes.rel('A1', 'quantidade'), 2::numeric, 'cancelada não conta e a devolvida sai');
select is(testes.rel('A1', 'valor'), 200.00, 'valor líquido');
select is(testes.rel('A1', 'custo'), 80.00, 'custo líquido');
select is(round((testes.rel('A1', 'valor_com_custo') - testes.rel('A1', 'custo')) * 100 / testes.rel('A1', 'valor_com_custo'), 1), 60.0,
  'margem de 60% (custo 40, preço 100)');
select is(round((testes.rel('A1', 'valor_com_custo') - testes.rel('A1', 'custo')) * 100 / testes.rel('A1', 'custo'), 1), 150.0,
  'markup de 150%');
select is(testes.rel('A1', 'devolvidas'), 1::numeric, 'devolvidas no período');
select is(testes.rel('B1', 'quantidade_sem_custo'), 2::numeric, 'sabonete sem custo marcado');
select is(testes.rel('B1', 'valor_com_custo'), 0::numeric, 'sem custo fica fora da margem');
select is(testes.rel('A1', 'saldo'), 8::numeric, 'saldo de hoje na loja');
select is(testes.linha(testes.t('rel')::jsonb, 'A1') ->> 'produto_id', testes.t('pA1'), 'traz o produto para agrupar');
select is(jsonb_array_length(public.relatorio_vendas(testes.hoje(), testes.hoje(), '{"tipo": "corpo"}')), 1, 'filtro de tipo');
select is(public.relatorio_vendas(testes.hoje(), testes.hoje(), '{"genero": "feminino"}') -> 0 ->> 'codigo', 'A1', 'filtro de gênero');
select is(public.relatorio_vendas(testes.hoje() - 10, testes.hoje() - 1), '[]'::jsonb, 'período sem venda');
select throws_ok($$ select public.relatorio_vendas(testes.hoje(), testes.hoje() - 1) $$, 'P0001', 'Período inválido.', 'período invertido');

-- ---------------------------------------------------------------------------
-- Sem saída
-- ---------------------------------------------------------------------------
select is(public.relatorio_sem_saida(30), '[]'::jsonb, 'estoque recém-chegado não aparece como sem saída');
select testes.sair();
update public.movimentos set quando = quando - interval '40 days' where variacao_id = testes.v('vC1');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is(jsonb_array_length(public.relatorio_sem_saida(30)), 1, 'só a colônia está sem saída');
select is((public.relatorio_sem_saida(30) -> 0 ->> 'valor')::numeric, 300.00, 'valor parado ao custo');
select is((public.relatorio_sem_saida(30) -> 0 ->> 'dias_sem_venda')::int, 40, 'dias sem venda');
select is(public.relatorio_sem_saida(30) -> 0 ->> 'ultima_venda', null, 'nunca vendeu');
select is(public.relatorio_sem_saida(60), '[]'::jsonb, 'com 60 dias ainda não entra');
select is(public.relatorio_sem_saida(30, '{"tipo": "corpo"}'), '[]'::jsonb, 'filtro na sem saída');

-- ---------------------------------------------------------------------------
-- Comprados juntos
-- ---------------------------------------------------------------------------
insert into testes.ctx values ('juntos', public.relatorio_comprados_juntos(testes.hoje(), testes.hoje())::text);
select is((testes.t('juntos')::jsonb -> 'resumo' ->> 'vendas')::int, 3, 'três vendas concluídas');
select is((testes.t('juntos')::jsonb -> 'resumo' ->> 'vendas_multi')::int, 2, 'duas com mais de um produto');
select is(jsonb_array_length(testes.t('juntos')::jsonb -> 'pares'), 1, 'um par com 2 vendas juntas');
select is((testes.t('juntos')::jsonb -> 'pares' -> 0 ->> 'juntas')::int, 2, 'vendas juntas');
select is((select case when p -> 'a' ->> 'id' = testes.t('pA1') then (p ->> 'a_leva_b')::numeric else (p ->> 'b_leva_a')::numeric end
  from jsonb_array_elements(testes.t('juntos')::jsonb -> 'pares') p), 66.7, 'quem leva o perfume leva o sabonete em 67%');
select is((select case when p -> 'a' ->> 'id' = testes.t('pB1') then (p ->> 'a_leva_b')::numeric else (p ->> 'b_leva_a')::numeric end
  from jsonb_array_elements(testes.t('juntos')::jsonb -> 'pares') p), 100.0, 'quem leva o sabonete sempre leva o perfume');
select is(jsonb_array_length(public.relatorio_comprados_juntos(testes.hoje(), testes.hoje(), testes.v('pC1')) -> 'pares'), 0,
  'filtro por produto');

-- ---------------------------------------------------------------------------
-- Permissões e isolamento
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$ select public.relatorio_vendas(testes.hoje(), testes.hoje()) $$, '42501', null, 'caixa não vê relatório de vendas');
select throws_ok($$ select public.relatorio_sem_saida(30) $$, '42501', null, 'caixa não vê sem saída');
select throws_ok($$ select public.relatorio_comprados_juntos(testes.hoje(), testes.hoje()) $$, '42501', null, 'caixa não vê comprados juntos');
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is(public.relatorio_vendas(testes.hoje(), testes.hoje()), '[]'::jsonb, 'outra loja não vê as vendas');
select is(public.relatorio_sem_saida(30), '[]'::jsonb, 'outra loja não vê o estoque');
select is(public.relatorio_comprados_juntos(testes.hoje(), testes.hoje()) -> 'pares', '[]'::jsonb, 'outra loja não vê os pares');
select testes.anonimo();
select throws_ok($$ select public.relatorio_vendas(current_date, current_date) $$, '42501', null, 'sem login não chama');

select * from finish();
rollback;
