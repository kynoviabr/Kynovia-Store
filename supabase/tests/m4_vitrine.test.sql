-- Testes da Vitrine (M4). Rodar com: npm test (supabase test db).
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
select public.salvar_produto('{"nome": "Perfume Azul", "tipo": "perfume", "concentracao": "edp", "genero": "feminino", "variacoes": [{"codigo": "A1", "nome": "100 ml", "volume": "100", "unidade": "ml", "ean": "7891000000007", "preco_venda": "100"}]}'::jsonb);
select public.salvar_produto('{"nome": "Sabonete Rosa", "tipo": "corpo", "variacoes": [{"codigo": "B1", "preco_venda": "20"}]}'::jsonb);
select public.salvar_produto('{"nome": "Colônia Verde", "tipo": "perfume", "concentracao": "edt", "genero": "masculino", "variacoes": [{"codigo": "C1", "nome": "50 ml", "volume": "50", "unidade": "ml", "preco_venda": "200"}]}'::jsonb);
select testes.sair();
insert into testes.ctx select 'v' || codigo, id::text from public.variacoes where tenant_id = testes.v('t1');
insert into testes.ctx select 'p' || v.codigo, v.produto_id::text from public.variacoes v where v.tenant_id = testes.v('t1');
insert into testes.ctx select 'loja', id::text from public.locais_estoque where tenant_id = testes.v('t1');
insert into testes.ctx select 'dinheiro', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'dinheiro';
create function testes.vender(p_variacao text, p_qtd int, p_extra jsonb default '{}') returns jsonb language plpgsql as $$
begin
  return public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
    'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v(p_variacao), 'quantidade', p_qtd)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'),
      'valor', (select p_qtd * preco_venda from public.variacoes where id = testes.v(p_variacao))::text))) || p_extra);
end $$;
create function testes.ids(r jsonb) returns text[] language sql as $$
  select coalesce(array_agg(e ->> 'id' order by o), '{}') from jsonb_array_elements(r -> 'itens') with ordinality x(e, o) $$;
grant execute on all functions in schema testes to authenticated, anon;

-- Estoque: A1 e B1 com 10; C1 sem estoque (esgotado).
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.importar_contagem_inicial(testes.v('loja'), '[
  {"linha": 2, "codigo": "A1", "quantidade": "10"},
  {"linha": 3, "codigo": "B1", "quantidade": "10"}]'::jsonb, true);

-- Vendas: B1 × 3 e A1 × 1. Uma venda de A1 × 5 cancelada não conta.
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
select testes.vender('vB1', 3);
select testes.vender('vA1', 1);
insert into testes.ctx values ('vcanc', (testes.vender('vA1', 5) ->> 'id'));
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.cancelar_venda(testes.v('vcanc'), 'Teste de cancelamento');

-- ---------------------------------------------------------------------------
-- Ordem e selo
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((public.vitrine('{}'::jsonb) ->> 'total')::int, 3, 'vitrine mostra os três produtos');
select is(testes.ids(public.vitrine('{}'::jsonb)), array[testes.t('pB1'), testes.t('pA1'), testes.t('pC1')],
  'mais vendido primeiro, venda cancelada não conta e esgotado no fim');
select is((public.vitrine('{}'::jsonb) -> 'itens' -> 2 ->> 'esgotado')::boolean, true, 'esgotado marcado');
select is((public.vitrine('{}'::jsonb) -> 'itens' -> 0 ->> 'mais_vendido')::boolean, true, 'selo de mais vendido');
select is((public.vitrine('{}'::jsonb) -> 'itens' -> 2 ->> 'mais_vendido')::boolean, false, 'sem venda, sem selo');
select is((public.vitrine('{}'::jsonb) -> 'itens' -> 0 -> 'tamanhos' -> 0 ->> 'saldo')::int, 2, 'disponível');
select ok(not (public.vitrine('{}'::jsonb)::text ~ 'custo'), 'vitrine não traz custo');
select is((public.vitrine('{}'::jsonb) ->> 'tem_mais')::boolean, false, 'uma página só');
select is(public.vitrine('{}'::jsonb, 1) -> 'itens', '[]'::jsonb, 'página seguinte vazia');

-- Devolução conta: devolver as 3 unidades de B1 deixa o A1 na frente.
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.registrar_devolucao(jsonb_build_object('id', gen_random_uuid(),
  'venda_id', (select venda_id from public.vendas_itens where variacao_id = testes.v('vB1') limit 1),
  'destino', 'reembolso', 'forma_reembolso', testes.v('dinheiro'),
  'itens', jsonb_build_array(jsonb_build_object('item_id', (select id from public.vendas_itens where variacao_id = testes.v('vB1') limit 1),
    'quantidade', 3, 'estado', 'lacrado'))));
select is(public.vitrine('{}'::jsonb) -> 'itens' -> 0 ->> 'id', testes.t('pA1'), 'devolvido sai da conta de mais vendidos');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select testes.vender('vB1', 2);

-- ---------------------------------------------------------------------------
-- Filtros, busca e ordem
-- ---------------------------------------------------------------------------
select is(testes.ids(public.vitrine('{"genero": "feminino"}'::jsonb)), array[testes.t('pA1')], 'filtro de gênero');
select is(testes.ids(public.vitrine('{"concentracao": "edt"}'::jsonb)), array[testes.t('pC1')], 'filtro de concentração');
select is(testes.ids(public.vitrine('{"tipo": "corpo"}'::jsonb)), array[testes.t('pB1')], 'filtro de tipo');
select is(testes.ids(public.vitrine('{"volume": "31a60"}'::jsonb)), array[testes.t('pC1')], 'filtro de volume');
select is(testes.ids(public.vitrine('{"preco_min": "50", "preco_max": "150"}'::jsonb)), array[testes.t('pA1')], 'faixa de preço');
select is((public.vitrine('{"estoque": true}'::jsonb) ->> 'total')::int, 2, 'só com estoque');
select is(testes.ids(public.vitrine('{"q": "azul"}'::jsonb)), array[testes.t('pA1')], 'busca pelo nome, sem acento');
select is(testes.ids(public.vitrine('{"q": "colonia"}'::jsonb)), array[testes.t('pC1')], 'busca sem acento acha Colônia');
select is((public.vitrine('{"q": "7891000000007"}'::jsonb) -> 'itens' -> 0 ->> 'exato')::boolean, true, 'EAN exato');
select is(testes.ids(public.vitrine('{"ordem": "menor_preco"}'::jsonb)), array[testes.t('pB1'), testes.t('pA1'), testes.t('pC1')],
  'menor preço, com o esgotado no fim');
select is(testes.ids(public.vitrine('{"ordem": "maior_preco"}'::jsonb)), array[testes.t('pA1'), testes.t('pB1'), testes.t('pC1')],
  'maior preço, com o esgotado no fim');
select is((public.vitrine('{"q": "xyzxyz"}'::jsonb) ->> 'total')::int, 0, 'busca sem resultado');

-- ---------------------------------------------------------------------------
-- Carrinho
-- ---------------------------------------------------------------------------
select is(public.carrinho_atual(), null, 'sem carrinho no começo');
select is((public.carrinho_incluir(testes.v('vA1')) ->> 'total')::numeric, 100.00, 'inclui um item');
select is((public.carrinho_incluir(testes.v('vA1')) -> 'itens' -> 0 ->> 'quantidade')::int, 2, 'incluir de novo soma');
select is((public.carrinho_incluir(testes.v('vB1')) ->> 'unidades')::int, 3, 'três unidades no carrinho');
select throws_ok($$ select public.carrinho_incluir(testes.v('vC1')) $$, 'P0001', 'Sem estoque na loja para incluir mais.', 'esgotado não entra');
select throws_ok($$ select public.carrinho_incluir(testes.v('vA1'), 100) $$, 'P0001', 'Quantidade inválida.', 'quantidade acima de 99');
select is(jsonb_array_length(public.carrinho_alterar((select id from public.carrinhos_itens where variacao_id = testes.v('vB1')), 0) -> 'itens'), 1,
  'quantidade zero tira o item');
insert into testes.ctx values ('carrinho_caixa', public.carrinho_atual() ->> 'id');

-- O gerente monta outro carrinho e manda para o caixa.
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is(public.carrinho_atual(), null, 'cada pessoa tem o próprio carrinho');
select is((select count(*)::int from public.carrinhos), 0, 'gerente não lê o carrinho em montagem do caixa');
select throws_ok($$ select public.carrinho_enviar('Maria') $$, 'P0001', 'Inclua pelo menos um item antes de mandar.', 'carrinho vazio não vai');
select public.carrinho_incluir(testes.v('vB1'), 2);
insert into testes.ctx values ('enviado', public.carrinho_enviar('  Maria, blusa azul  ')::text);
select is(public.carrinho_atual(), null, 'depois de mandar, o gerente começa outro');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(jsonb_array_length(public.carrinhos_enviados()), 1, 'caixa vê uma venda esperando');
select is(public.carrinhos_enviados() -> 0 ->> 'referencia', 'Maria, blusa azul', 'com a referência do cliente');
select isnt(public.carrinhos_enviados() -> 0 ->> 'montado_por', null, 'e quem montou');
select is((select count(*)::int from public.carrinhos where id = testes.v('enviado')), 1, 'caixa lê o carrinho enviado');
select is((public.carrinho_puxar(testes.v('enviado')) -> 'itens' -> 0 ->> 'quantidade')::int, 2, 'caixa puxa a venda com os itens');
select is((select vendedor_id from public.carrinhos where id = testes.v('enviado')),
  (select id from public.vendedores where usuario_id = testes.v('gerente1')), 'quem montou fica como vendedor');
select is(jsonb_array_length(public.carrinhos_enviados()), 0, 'venda puxada sai da lista');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok($$ select public.carrinho_puxar(testes.v('enviado')) $$, 'P0001', 'Outro caixa já abriu esta venda.', 'só um caixa por vez');
select throws_ok($$ select public.carrinho_puxar(testes.v('carrinho_caixa')) $$, 'P0001', 'Esta venda não está mais disponível.',
  'ninguém puxa o carrinho em montagem de outra pessoa');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select lives_ok($$ select testes.vender('vB1', 2, jsonb_build_object('carrinho_id', testes.v('enviado'))) $$, 'venda finalizada com o carrinho');
select is((select count(*)::int from public.carrinhos where id = testes.v('enviado')), 0, 'a venda apaga o carrinho');
select lives_ok($$ select testes.vender('vB1', 1, '{"carrinho_id": "nao-e-uuid"}'::jsonb) $$, 'carrinho_id inválido não atrapalha a venda');

-- Descartar e vencer.
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.carrinho_incluir(testes.v('vA1'));
insert into testes.ctx values ('descartar', public.carrinho_enviar()::text);
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select lives_ok($$ select public.carrinho_descartar(testes.v('descartar')) $$, 'caixa descarta venda esperando');
select throws_ok($$ select public.carrinho_descartar(testes.v('descartar')) $$, 'P0001', 'Esta venda não está mais disponível.', 'não descarta duas vezes');
select testes.sair();
update public.carrinhos set expira_em = now() - interval '1 minute' where id = testes.v('carrinho_caixa');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(public.carrinho_atual(), null, 'carrinho vencido some');
select throws_ok($$ select public.carrinho_puxar(testes.v('carrinho_caixa')) $$, 'P0001', 'Esta venda não está mais disponível.', 'vencido não abre');
select lives_ok($$ select public.carrinho_incluir(testes.v('vA1')) $$, 'novo carrinho no lugar do vencido');
select testes.sair();
select is((select count(*)::int from public.carrinhos where id = testes.v('carrinho_caixa')), 0, 'o vencido foi apagado');

-- Sem caixa aberto.
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.fechar_caixa((public.resumo_caixa() ->> 'dinheiro')::numeric);
select throws_ok($$ select public.carrinho_incluir(testes.v('vA1')) $$, 'P0001', 'Abra o caixa para vender.', 'sem caixa não inclui');
select is((public.vitrine('{}'::jsonb) ->> 'total')::int, 3, 'sem caixa, a vitrine continua para consulta');

-- ---------------------------------------------------------------------------
-- Isolamento e sem login
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((public.vitrine('{}'::jsonb) ->> 'total')::int, 0, 'outra loja não vê a vitrine');
select is((select count(*)::int from public.carrinhos), 0, 'outra loja não lê carrinhos');
select is((select count(*)::int from public.carrinhos_itens), 0, 'outra loja não lê itens');
select is(public.carrinhos_enviados(), '[]'::jsonb, 'outra loja não vê vendas esperando');
select throws_ok($$ select public.carrinho_incluir(testes.v('vA1')) $$, 'P0001', null, 'outra loja não inclui produto daqui');
select testes.anonimo();
select throws_ok($$ select public.vitrine('{}'::jsonb) $$, '42501', null, 'sem login não vê a vitrine');
select throws_ok($$ select count(*) from public.carrinhos $$, '42501', null, 'sem login não lê carrinhos');

select * from finish();
rollback;
