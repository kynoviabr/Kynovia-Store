-- Testes de RLS e regras do M9 (trocas e devolução). Rodar com: npm test (supabase test db).
-- Cenário: loja 1 com dono, gerente e caixa; loja 2 com dono.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Auxiliares (iguais aos do M1 a M3)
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

create function testes.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create table testes.ctx (chave text primary key, valor text);
grant usage on schema testes to authenticated, anon;
grant select, insert on testes.ctx to authenticated, anon;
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

-- Catálogo: A (custo 100) e C (custo 10), com 10 unidades de cada na Loja.
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.salvar_produto('{"marca": "Maison Teste", "nome": "Água de Rosas", "tipo": "perfume",
  "variacoes": [{"volume": "50", "ean": "4006381333931", "preco_venda": "289.90", "custo": "100"}]}'::jsonb);
select public.salvar_produto('{"nome": "Sabonete", "tipo": "corpo", "variacoes": [{"codigo": "SC2", "preco_venda": "19.90", "custo": "10"}]}'::jsonb);
select testes.sair();
insert into testes.ctx select 'vA', id::text from public.variacoes where tenant_id = testes.v('t1') and ean = '4006381333931';
insert into testes.ctx select 'vC', id::text from public.variacoes where tenant_id = testes.v('t1') and codigo = 'SC2';
insert into testes.ctx select 'loja', id::text from public.locais_estoque where tenant_id = testes.v('t1');
insert into testes.ctx select 'dinheiro', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'dinheiro';
insert into testes.ctx select 'pix', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'pix';
insert into testes.ctx select 'fiado', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'fiado';
update public.formas_pagamento set ativa = true where id = testes.v('fiado');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.importar_contagem_inicial(testes.v('loja'), '[
  {"linha": 2, "codigo": "4006381333931", "quantidade": "10"},
  {"linha": 3, "codigo": "SC2", "quantidade": "10"}]'::jsonb, true);

select testes.sair();
create function testes.saldo(p text) returns int language sql as $$
  select quantidade from public.saldos where variacao_id = testes.v(p) and local_id = testes.v('loja') $$;
create function testes.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function testes.credito(p text) returns numeric language sql as $$
  select coalesce(sum(valor), 0) from public.creditos_clientes where cliente_id = testes.v(p) $$;
create function testes.item(p_venda text, p_variacao text) returns bigint language sql as $$
  select id from public.vendas_itens where venda_id = testes.v(p_venda) and variacao_id = testes.v(p_variacao) $$;
create function testes.devolver(p_venda text, p_variacao text, p_qtd int, p_estado text, p_extra jsonb default '{}')
returns jsonb language plpgsql as $$
begin
  return public.registrar_devolucao(jsonb_build_object('id', gen_random_uuid(), 'venda_id', testes.v(p_venda),
    'itens', jsonb_build_array(jsonb_build_object('item_id', testes.item(p_venda, p_variacao), 'quantidade', p_qtd, 'estado', p_estado))) || p_extra);
end $$;
grant execute on all functions in schema testes to authenticated, anon;
insert into testes.ctx select 'credito_loja', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'credito_loja';

select is((select count(*)::int from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'credito_loja' and ativa), 1,
  'loja nasce com a forma Crédito da loja');
select is((select prazo_troca from public.lojas where id = testes.v('l1')), 30, 'prazo de troca começa em 30 dias');

-- Venda 1: 2 perfumes + 1 sabonete = 599,70, com 59,97 de desconto na venda (10%) = 539,73.
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.definir_pin('1234');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
insert into testes.ctx values ('maria', public.salvar_cliente('{"nome": "Maria Silva", "telefone": "11999990000"}'::jsonb)::text);
insert into testes.ctx values ('v1', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('v1'), 'desconto_venda', '59.97', 'pin', '1234',
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA'), 'quantidade', 2), jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '539.73'))));

-- ---------------------------------------------------------------------------
-- Detalhe e devolução de item lacrado para crédito
-- ---------------------------------------------------------------------------
select is((public.detalhe_troca(testes.v('v1')) -> 'itens' -> 0 ->> 'valor_unitario')::numeric, 260.91,
  'valor do perfume devolvido: 289,90 com o desconto proporcional da venda');
select is((select count(*)::int from public.buscar_vendas_troca(1)), 1, 'busca a venda pelo número');

select throws_ok($$ select testes.devolver('v1', 'vA', 1, 'lacrado') $$, 'P0001', 'Escolha o cliente que vai receber o crédito.',
  'crédito exige cliente');
select is((testes.devolver('v1', 'vA', 1, 'lacrado', jsonb_build_object('cliente_id', testes.v('maria'))) ->> 'credito')::numeric, 260.91,
  'caixa devolve perfume lacrado para crédito');
select is(testes.saldo('vA'), 9, 'item lacrado volta ao estoque');
select is(testes.credito('maria'), 260.91, 'crédito entra no saldo do cliente');
-- Depois, o sabonete com defeito (17,91) também vira crédito: 278,82.
select throws_ok($$ select testes.devolver('v1', 'vA', 2, 'lacrado', jsonb_build_object('cliente_id', testes.v('maria'))) $$, 'P0001',
  'Só restam 1 unidade(s) de Maison Teste · Água de Rosas · 50 ml para devolver.', 'não devolve mais do que sobrou');
select throws_ok($$ select testes.devolver('v1', 'vA', 1, 'aberto') $$, 'P0001',
  'Informe se Maison Teste · Água de Rosas · 50 ml está lacrado ou com defeito.', 'estado precisa ser lacrado ou defeito');

-- ---------------------------------------------------------------------------
-- Defeito, reembolso e prazo exigem liberação
-- ---------------------------------------------------------------------------
select throws_like($$ select testes.devolver('v1', 'vC', 1, 'defeito', jsonb_build_object('cliente_id', testes.v('maria'))) $$,
  'Produto aberto com defeito.%', 'caixa não aceita defeito sem PIN');
select lives_ok($$ select testes.devolver('v1', 'vC', 1, 'defeito', jsonb_build_object('cliente_id', testes.v('maria'), 'pin', '1234')) $$,
  'PIN do gerente libera o defeito');
select is(testes.saldo('vC'), 9, 'item com defeito não volta ao estoque');
select testes.sair();
select is((select count(*)::int from public.perdas where tenant_id = testes.v('t1') and estado = 'aprovada' and variacao_id = testes.v('vC')), 1,
  'item com defeito vira perda aprovada');
select is((select valor_total from public.perdas_valores pv join public.perdas p on p.id = pv.perda_id where p.variacao_id = testes.v('vC')), 10.00,
  'perda do defeito pelo custo');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_like(format($$ select testes.devolver('v1', 'vA', 1, 'lacrado', jsonb_build_object('destino', 'reembolso', 'forma_reembolso', %L)) $$, testes.v('dinheiro')),
  'Reembolso em dinheiro%', 'caixa não reembolsa sem PIN');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((testes.devolver('v1', 'vA', 1, 'lacrado', jsonb_build_object('destino', 'reembolso', 'forma_reembolso', testes.v('dinheiro'))) ->> 'reembolso')::numeric,
  260.91, 'dono reembolsa em dinheiro');
-- Dinheiro: 100 + 539,73 − 260,91 = 378,82.
select is((public.resumo_caixa() ->> 'dinheiro')::numeric, 378.82, 'reembolso sai do dinheiro esperado no caixa');
select throws_ok($$ select public.cancelar_venda(testes.v('v1'), 'Teste') $$, 'P0001',
  'Esta venda já teve devolução. Faça outra devolução em vez de cancelar.', 'venda com devolução não é cancelada');

select testes.sair();
insert into testes.ctx values ('v2', gen_random_uuid()::text);
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.finalizar_venda(jsonb_build_object('id', testes.v('v2'), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '19.90'))));
select testes.sair();
update public.vendas set criada_em = now() - interval '40 days' where id = testes.v('v2');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_like($$ select testes.devolver('v2', 'vC', 1, 'lacrado') $$, 'A venda tem 40 dias e o prazo de troca é de 30.%',
  'fora do prazo pede liberação');

-- ---------------------------------------------------------------------------
-- Crédito como pagamento
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('credito_loja'), 'valor', '19.90')))) $$,
  'P0001', 'Escolha o cliente para usar o crédito.', 'crédito exige cliente na venda');
select throws_ok($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA'), 'quantidade', 2)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('credito_loja'), 'valor', '579.80')))) $$,
  'P0001', 'Crédito insuficiente. O saldo do cliente é R$ 278,82.', 'não usa mais crédito do que tem');
insert into testes.ctx values ('v3', gen_random_uuid()::text);
select is((public.finalizar_venda(jsonb_build_object('id', testes.v('v3'), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('credito_loja'), 'valor', '10'), jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))))
  ->> 'troco')::numeric, 10.10, 'troca: crédito e dinheiro juntos, troco só do dinheiro');
select is(testes.credito('maria'), 268.82, 'crédito usado baixa o saldo');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.cancelar_venda(testes.v('v3'), 'Cliente desistiu');
select is(testes.credito('maria'), 278.82, 'cancelar a venda devolve o crédito usado');

-- ---------------------------------------------------------------------------
-- Fiado, comissão e repetição
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
insert into testes.ctx values ('v4', gen_random_uuid()::text);
select testes.sair();
update public.formas_pagamento set ativa = true where id = testes.v('fiado');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.finalizar_venda(jsonb_build_object('id', testes.v('v4'), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 2)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('fiado'), 'valor', '39.80'))));
select is((testes.devolver('v4', 'vC', 1, 'lacrado') ->> 'fiado')::numeric, 19.90, 'devolução abate o fiado da venda');
select is((select valor - recebido from public.fiados where venda_id = testes.v('v4')), 19.90, 'fiado fica com o restante');
select is(testes.credito('maria'), 278.82, 'o que abate o fiado não vira crédito');

insert into testes.ctx values ('d1', gen_random_uuid()::text);
select lives_ok($$ select public.registrar_devolucao(jsonb_build_object('id', testes.v('d1'), 'venda_id', testes.v('v4'),
  'itens', jsonb_build_array(jsonb_build_object('item_id', testes.item('v4', 'vC'), 'quantidade', 1, 'estado', 'lacrado')))) $$,
  'devolve a última unidade');
select is((public.registrar_devolucao(jsonb_build_object('id', testes.v('d1'), 'venda_id', testes.v('v4'), 'itens', '[]'::jsonb)) ->> 'repetida')::boolean,
  true, 'reenvio da mesma devolução não duplica');
select is((select estado from public.fiados where venda_id = testes.v('v4')), 'cancelado', 'fiado zerado sem pagamento fica cancelado');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select ok((select devolucoes from public.resumo_comissoes(testes.hoje()) r join public.vendedores vd on vd.id = r.vendedor_id
  where vd.usuario_id = testes.v('caixa1')) > 0, 'devolução aparece na comissão do vendedor da venda');

-- ---------------------------------------------------------------------------
-- Crédito manual, RLS e anon
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.ajustar_credito(testes.v('maria'), 10, 'Cortesia') $$, '42501', NULL, 'gerente não ajusta crédito');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok($$ select public.ajustar_credito(testes.v('maria'), -1000, 'Erro') $$, 'P0001',
  'O ajuste deixaria o saldo negativo. Saldo atual: R$ 278,82.', 'ajuste não deixa saldo negativo');
select is(public.ajustar_credito(testes.v('maria'), 11.18, 'Arredondamento'), 290.00, 'dono ajusta o crédito com motivo');
select is((select credito from public.buscar_clientes('maria')), 290.00, 'busca de cliente mostra o crédito');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select count(*)::int from public.devolucoes), 4, 'caixa vê as devoluções que registrou');
select throws_ok($$ update public.creditos_clientes set valor = 1000 $$, '42501', NULL, 'ninguém altera crédito direto');

select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select count(*)::int from public.devolucoes), 0, 'outro tenant não lê devoluções');
select is((select count(*)::int from public.creditos_clientes), 0, 'outro tenant não lê créditos');
select is(public.detalhe_troca(testes.v('v1')), null, 'outro tenant não vê a venda para troca');

select testes.sair();
set local role anon;
select throws_ok($$ select public.registrar_devolucao('{}'::jsonb) $$, '42501', NULL, 'anon não devolve');
reset role;

select * from finish();
rollback;
