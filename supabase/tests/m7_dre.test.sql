-- Testes de RLS e regras do M7 (despesas e DRE). Rodar com: npm test (supabase test db).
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
create function testes.item(p_venda text, p_variacao text) returns bigint language sql as $$
  select id from public.vendas_itens where venda_id = testes.v(p_venda) and variacao_id = testes.v(p_variacao) $$;
create function testes.devolver(p_venda text, p_variacao text, p_qtd int, p_estado text, p_extra jsonb default '{}')
returns jsonb language plpgsql as $$
begin
  return public.registrar_devolucao(jsonb_build_object('id', gen_random_uuid(), 'venda_id', testes.v(p_venda),
    'itens', jsonb_build_array(jsonb_build_object('item_id', testes.item(p_venda, p_variacao), 'quantidade', p_qtd, 'estado', p_estado))) || p_extra);
end $$;
create function testes.dre(p text) returns numeric language sql as $$ select (public.dre(testes.hoje()) -> 'atual' ->> p)::numeric $$;
create function testes.categoria(p text) returns uuid language sql as $$ select id from public.categorias_despesa where tenant_id = testes.v('t1') and nome = p $$;
grant execute on all functions in schema testes to authenticated, anon;
insert into testes.ctx select 'credito', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'credito';

select is((select grupo from public.categorias_despesa where tenant_id = testes.v('t1') and nome = 'Compra de mercadoria'), 'mercadoria',
  '"Fornecedores" vira "Compra de mercadoria", fora do DRE');
select is((select grupo from public.categorias_despesa where tenant_id = testes.v('t1') and nome = 'Retirada do dono'), 'retirada',
  'loja ganha a categoria "Retirada do dono"');
select is((select count(*)::int from public.categorias_despesa where tenant_id = testes.v('t1') and nome = 'Fornecedores'), 0, 'não sobra "Fornecedores"');

-- ---------------------------------------------------------------------------
-- Movimento do mês
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.configurar_pdv(jsonb_build_object('limite_desconto', '10', 'taxas', jsonb_build_array(jsonb_build_object('id', testes.v('credito'), 'taxa', '2'))));
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
insert into testes.ctx values ('maria', public.salvar_cliente('{"nome": "Maria Silva", "telefone": "11999990000"}'::jsonb)::text);
-- V1: perfume no cartão de crédito (taxa 2%).
select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('credito'), 'valor', '289.90'))));
-- V2: 2 sabonetes em dinheiro, com troco.
insert into testes.ctx values ('v2', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('v2'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 2)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '50'))));
-- V3: sabonete no fiado.
select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('fiado'), 'valor', '19.90'))));
-- V4: cancelada no mesmo dia.
insert into testes.ctx values ('v4', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('v4'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '19.90'))));
select public.receber_fiado((select id from public.fiados where cliente_id = testes.v('maria')), testes.v('pix'), 10);
-- Devolução de 1 sabonete lacrado da V2, para crédito.
select testes.devolver('v2', 'vC', 1, 'lacrado', jsonb_build_object('cliente_id', testes.v('maria')));

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.cancelar_venda(testes.v('v4'), 'Desistiu');
-- Perda aprovada de 1 sabonete (custo 10) e ajuste de 1 perfume a menos (custo 100).
insert into testes.ctx values ('perda', gen_random_uuid()::text);
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.registrar_perda(jsonb_build_object('id', testes.v('perda'), 'variacao_id', testes.v('vC'), 'quantidade', '1', 'motivo', 'quebrou'));
select public.decidir_perda(testes.v('perda'), true);
select public.ajustar_estoque(testes.v('vA'), testes.v('loja'), testes.saldo('vA') - 1, 'Conferência');

-- ---------------------------------------------------------------------------
-- Despesas
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$ select public.salvar_despesa(jsonb_build_object('id', gen_random_uuid(), 'categoria_id', testes.categoria('Energia'),
  'descricao', 'Conta de luz', 'valor', '150', 'paga', true, 'data_pagamento', testes.hoje(), 'forma_id', testes.v('pix'))) $$,
  '42501', NULL, 'caixa não lança despesa');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
insert into testes.ctx values ('energia', gen_random_uuid()::text);
select lives_ok($$ select public.salvar_despesa(jsonb_build_object('id', testes.v('energia'), 'categoria_id', testes.categoria('Energia'),
  'descricao', 'Conta de luz', 'valor', '150', 'paga', true, 'data_pagamento', testes.hoje(), 'forma_id', testes.v('pix'))) $$,
  'gerente lança despesa paga');
select throws_ok($$ select public.salvar_despesa(jsonb_build_object('id', gen_random_uuid(), 'categoria_id', testes.categoria('Energia'),
  'descricao', 'Futura', 'valor', '10', 'paga', true, 'data_pagamento', testes.hoje() + 1, 'forma_id', testes.v('pix'))) $$,
  'P0001', 'Informe a data do pagamento, hoje ou antes.', 'pagamento no futuro é recusado');
select lives_ok($$ select public.salvar_despesa(jsonb_build_object('id', gen_random_uuid(), 'categoria_id', testes.categoria('Embalagens'),
  'descricao', 'Sacolas', 'valor', '20', 'paga', true, 'data_pagamento', testes.hoje(), 'forma_id', testes.v('dinheiro'), 'saiu_do_caixa', true)) $$,
  'despesa paga com dinheiro da gaveta');
select is((select count(*)::int from public.caixa_movimentos where tenant_id = testes.v('t1') and tipo = 'sangria' and motivo = 'Despesa: Sacolas'), 1,
  'dinheiro da gaveta vira sangria no caixa');
select throws_like($$ select public.salvar_despesa(jsonb_build_object('id', gen_random_uuid(), 'categoria_id', testes.categoria('Embalagens'),
  'descricao', 'Cara', 'valor', '5000', 'paga', true, 'data_pagamento', testes.hoje(), 'forma_id', testes.v('dinheiro'), 'saiu_do_caixa', true)) $$,
  'O caixa não tem esse dinheiro (há R$ %).', 'não tira do caixa mais do que tem');
select lives_ok($$ select public.salvar_despesa(jsonb_build_object('id', gen_random_uuid(), 'categoria_id', testes.categoria('Compra de mercadoria'),
  'descricao', 'Distribuidora', 'valor', '500', 'paga', true, 'data_pagamento', testes.hoje(), 'forma_id', testes.v('pix'))) $$,
  'pagamento de mercadoria é registrado');
select lives_ok($$ select public.salvar_despesa(jsonb_build_object('id', gen_random_uuid(), 'categoria_id', testes.categoria('Retirada do dono'),
  'descricao', 'Pró-labore', 'valor', '300', 'paga', true, 'data_pagamento', testes.hoje(), 'forma_id', testes.v('pix'))) $$,
  'retirada do dono é registrada');
insert into testes.ctx values ('aluguel', gen_random_uuid()::text);
select lives_ok($$ select public.salvar_despesa(jsonb_build_object('id', testes.v('aluguel'), 'categoria_id', testes.categoria('Aluguel'),
  'descricao', 'Aluguel da loja', 'valor', '1000', 'vencimento', testes.hoje() + 5)) $$, 'conta a pagar');

-- ---------------------------------------------------------------------------
-- DRE
-- ---------------------------------------------------------------------------
-- Receita: 289,90 + (50 − 10,20 de troco) + 10 de fiado recebido = 339,70. Devolução 19,90.
-- CMV: 100 + 20 + 10 − 10 devolvido = 120. Taxa: 2% de 289,90 = 5,80.
-- Resultado: 339,70 − 19,90 − 120 − 5,80 − 10 de perda − 100 de diferença − 170 de despesas = −86,00.
select is(testes.dre('receita_vendas'), 339.70, 'receita: pagamentos sem fiado, menos troco, mais fiado recebido');
select is(testes.dre('devolucoes'), 19.90, 'devolução para crédito abate a receita');
select is(testes.dre('receita_liquida'), 319.80, 'receita líquida');
select is(testes.dre('cmv'), 120.00, 'CMV: custo vendido menos o que voltou lacrado; cancelada fora');
select is(testes.dre('lucro_bruto'), 199.80, 'lucro bruto');
select is(testes.dre('taxas'), 5.80, 'taxa da maquininha pelo percentual da forma');
select is(testes.dre('perdas'), 10.00, 'perda aprovada no mês');
select is(testes.dre('diferenca_estoque'), 100.00, 'falta de estoque ao custo');
select is(testes.dre('total_despesas'), 170.00, 'despesas pagas; conta a pagar, mercadoria e retirada fora');
select is(testes.dre('resultado'), -86.00, 'resultado do mês');
select is(testes.dre('retiradas'), 300.00, 'retirada do dono separada');
select is(testes.dre('resultado_apos_retiradas'), -386.00, 'resultado depois da retirada');
select is(testes.dre('compra_mercadoria'), 500.00, 'compra de mercadoria aparece à parte');
select is(testes.dre('vendas'), 3.00, 'venda cancelada não conta');
select is(testes.dre('ticket_medio'), 116.53, 'ticket médio: 349,60 ÷ 3');

select lives_ok($$ select public.pagar_despesa(testes.v('aluguel'), 980, testes.hoje(), testes.v('pix')) $$, 'baixa da conta com valor diferente');
select is(testes.dre('total_despesas'), 1150.00, 'conta paga entra no DRE pelo valor pago');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.cancelar_despesa(testes.v('energia'), 'Lançada em dobro') $$, '42501', NULL, 'gerente não cancela despesa');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok($$ select public.cancelar_despesa(testes.v('energia'), 'Lançada em dobro') $$, 'dono cancela despesa');
select is(testes.dre('total_despesas'), 1000.00, 'despesa cancelada sai do DRE');
select throws_ok($$ select public.salvar_despesa(jsonb_build_object('id', testes.v('energia'), 'categoria_id', testes.categoria('Energia'),
  'descricao', 'Outra', 'valor', '1', 'vencimento', testes.hoje())) $$, 'P0001',
  'Despesa paga ou cancelada não se edita. O dono pode cancelar.', 'despesa cancelada não se edita');

-- ---------------------------------------------------------------------------
-- Recorrentes
-- ---------------------------------------------------------------------------
select lives_ok($$ insert into testes.ctx values ('internet', public.salvar_recorrente(jsonb_build_object('categoria_id', testes.categoria('Internet e telefone'),
  'descricao', 'Internet', 'valor', '99,90', 'dia_vencimento', '31'))::text) $$, 'cadastra recorrente');
select is((select count(*)::int from public.despesas where recorrente_id = testes.v('internet')), 1, 'recorrente gera a conta do mês');
select is((select extract(day from vencimento + 1)::int from public.despesas where recorrente_id = testes.v('internet')), 1,
  'dia 31 vira o último dia do mês');
select is(public.gerar_recorrentes(), 0, 'gerar de novo no mesmo mês não duplica');

-- ---------------------------------------------------------------------------
-- Permissões, isolamento e anon
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select count(*)::int from public.despesas), 0, 'caixa não lê despesas');
select throws_ok($$ select public.dre(testes.hoje()) $$, '42501', NULL, 'caixa não vê o DRE');
select throws_ok($$ insert into public.despesas (id, tenant_id, loja_id, categoria_id, descricao, valor_previsto, estado, vencimento)
  values (gen_random_uuid(), testes.v('t1'), testes.v('l1'), testes.categoria('Energia'), 'x', 1, 'a_pagar', testes.hoje()) $$,
  '42501', NULL, 'ninguém grava despesa direto na tabela');

select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select count(*)::int from public.despesas), 0, 'outro tenant não lê despesas');
select is((public.dre(testes.hoje()) -> 'atual' ->> 'receita_vendas')::numeric, 0.00, 'DRE do outro tenant não traz nada da loja 1');
select throws_ok($$ select public.salvar_despesa(jsonb_build_object('id', gen_random_uuid(), 'categoria_id', testes.categoria('Energia'),
  'descricao', 'Invasão', 'valor', '1', 'vencimento', testes.hoje())) $$, 'P0001', 'Escolha a categoria.', 'não usa categoria de outra loja');

select testes.sair();
set local role anon;
select throws_ok($$ select public.dre(current_date) $$, '42501', NULL, 'anon não vê o DRE');
reset role;

select * from finish();
rollback;
