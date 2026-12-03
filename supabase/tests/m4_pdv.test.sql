-- Testes de RLS e regras do M4 (PDV). Rodar com: npm test (supabase test db).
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
grant execute on function testes.saldo(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Caixa
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok(format($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', %L, 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', %L, 'valor', '289.90')))) $$, testes.v('vA'), testes.v('dinheiro')),
  'P0001', 'Abra o caixa para vender.', 'sem caixa aberto não há venda');
select lives_ok($$ select public.abrir_caixa(100) $$, 'caixa abre com fundo de troco');
select throws_ok($$ select public.abrir_caixa(50) $$, 'P0001', 'O caixa já está aberto.', 'só um caixa aberto por loja');

-- ---------------------------------------------------------------------------
-- Venda em dinheiro, com troco, e reenvio
-- ---------------------------------------------------------------------------
insert into testes.ctx values ('v1', gen_random_uuid()::text);
select is(
  public.finalizar_venda(jsonb_build_object('id', testes.v('v1'),
    'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA'), 'quantidade', 2)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '600')))) - 'id' - 'avisos',
  '{"numero": 1, "total": 579.80, "troco": 20.20}'::jsonb, 'venda em dinheiro calcula o troco e numera');
select is(testes.saldo('vA'), 8, 'venda baixa o estoque do local que vende');
select is((public.finalizar_venda(jsonb_build_object('id', testes.v('v1'), 'itens', '[]'::jsonb)) ->> 'repetida')::boolean, true,
  'reenvio com o mesmo id devolve a venda gravada');
select is((select count(*)::int from public.vendas where id = testes.v('v1')), 1, 'reenvio não duplica');
select testes.sair();
select is((select count(*)::int from public.movimentos where origem_id = testes.v('v1') and tipo = 'venda'), 1, 'grava o movimento de venda');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));

select throws_ok(format($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', %L, 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', %L, 'valor', '200')))) $$, testes.v('vA'), testes.v('dinheiro')),
  'P0001', 'Falta receber R$ 89,90.', 'pagamento menor que o total é recusado');
select throws_ok(format($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', %L, 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', %L, 'valor', '300')))) $$, testes.v('vA'), testes.v('pix')),
  'P0001', 'O troco só sai do dinheiro. Confira os valores.', 'troco sem dinheiro é recusado');

-- ---------------------------------------------------------------------------
-- Desconto e PIN
-- ---------------------------------------------------------------------------
select throws_ok(format($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'desconto_venda', '57.98',
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', %L, 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', %L, 'valor', '231.92')))) $$, testes.v('vA'), testes.v('pix')),
  'P0001', 'Desconto acima de 10%. Peça a liberação de dono ou gerente.', 'caixa não dá desconto acima do limite sem liberação');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$ select public.definir_pin('1234') $$, '42501', NULL, 'caixa não tem PIN');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select lives_ok($$ select public.definir_pin('1234') $$, 'gerente define o PIN');
select is(public.tenho_pin(), true, 'gerente tem PIN');
select is((select count(*)::int from information_schema.role_table_grants where table_schema = 'plataforma' and table_name = 'pins' and grantee = 'authenticated'), 0,
  'ninguém do app lê o hash do PIN');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok(format($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'desconto_venda', '57.98', 'pin', '9999',
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', %L, 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', %L, 'valor', '231.92')))) $$, testes.v('vA'), testes.v('pix')),
  'P0001', 'PIN inválido.', 'PIN errado não libera');
insert into testes.ctx values ('v2', gen_random_uuid()::text);
select lives_ok($$ select public.finalizar_venda(jsonb_build_object('id', testes.v('v2'), 'desconto_venda', '57.98', 'pin', '1234',
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('pix'), 'valor', '231.92')))) $$, 'PIN do gerente libera o desconto');
select is((select desconto_liberado_por from public.vendas where id = testes.v('v2')), testes.v('gerente1'), 'venda guarda quem liberou');
select lives_ok($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1, 'desconto', '1.99')),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '17.91')))) $$, 'desconto dentro do limite passa sem PIN');
select throws_ok(format($$ update public.vendas set total = 1 where id = %L $$, testes.v('v1')), '42501', NULL, 'ninguém altera venda direto');

-- ---------------------------------------------------------------------------
-- Kit
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok(format($$ select public.salvar_kit(jsonb_build_object('nome', 'Kit', 'preco_venda', '300',
  'componentes', jsonb_build_array(jsonb_build_object('variacao_id', %L, 'quantidade', 1)))) $$, testes.v('vA')), '42501', NULL, 'caixa não cadastra kit');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok($$ insert into testes.ctx values ('kit', public.salvar_kit(jsonb_build_object('id', gen_random_uuid(), 'novo', true,
  'nome', 'Kit Presente Rosas', 'preco_venda', '300', 'codigo', 'KIT1',
  'componentes', jsonb_build_array(
    jsonb_build_object('variacao_id', testes.v('vA'), 'quantidade', 1),
    jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 2))))::text) $$, 'dono cadastra kit');
insert into testes.ctx select 'vKit', id::text from public.variacoes where produto_id = testes.v('kit');
select is((select count(*)::int from public.kits_componentes where kit_variacao_id = testes.v('vKit')), 2, 'kit grava os componentes');
select throws_ok($$ select public.ajustar_estoque(testes.v('vKit'), null, 5, 'teste') $$, 'P0001',
  'Kit não tem estoque próprio. Lance os produtos que formam o kit.', 'kit não tem estoque próprio');
select throws_ok(format($$ select public.salvar_produto(jsonb_build_object('id', %L, 'nome', 'Kit Presente Rosas', 'tipo', 'perfume',
  'variacoes', jsonb_build_array(jsonb_build_object('id', %L, 'preco_venda', '300')))) $$, testes.v('kit'), testes.v('vKit')),
  'P0001', 'Um kit não vira produto comum, nem o contrário. Cadastre um novo.', 'kit não troca de tipo');
select is((select count(*)::int from public.buscar_estoque('Kit Presente')), 0, 'kit fica fora da lista de estoque');
select is((select kit from public.buscar_itens_venda('KIT1')), true, 'PDV acha o kit pelo código');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select saldo from public.buscar_itens_venda('KIT1')), 4::bigint, 'disponível do kit é o do componente mais curto: 9 sabonetes ÷ 2');
insert into testes.ctx values ('v4', gen_random_uuid()::text);
select lives_ok($$ select public.finalizar_venda(jsonb_build_object('id', testes.v('v4'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vKit'), 'quantidade', 1, 'presente', true)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('pix'), 'valor', '300')))) $$, 'caixa vende o kit');
select is(testes.saldo('vA'), 6, 'kit baixa o perfume');
select is(testes.saldo('vC'), 7, 'kit baixa os dois sabonetes');
select is((select count(*)::int from public.vendas_itens_custo), 0, 'caixa não lê o custo da venda');

-- Venda sem saldo: conclui com aviso e o saldo fica negativo.
select is(jsonb_array_length(public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 20)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '398')))) -> 'avisos'), 1,
  'venda sem saldo conclui com aviso');
select is(testes.saldo('vC'), -13, 'saldo fica negativo');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((select c.custo_unitario from public.vendas_itens_custo c join public.vendas_itens i on i.id = c.item_id where i.venda_id = testes.v('v4')),
  120.00, 'custo do kit é a soma dos componentes: 100 + 2 × 10');
select is((select c.custo_unitario from public.vendas_itens_custo c join public.vendas_itens i on i.id = c.item_id where i.venda_id = testes.v('v1')),
  100.00, 'venda grava o custo médio do item');

-- ---------------------------------------------------------------------------
-- Clientes e fiado
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select lives_ok($$ insert into testes.ctx values ('maria', public.salvar_cliente('{"nome": "Maria Silva", "telefone": "(11) 99999-0000", "email": "maria@exemplo.com", "aceita_email": true}'::jsonb)::text) $$,
  'caixa cadastra cliente');
select throws_ok($$ select public.salvar_cliente('{"nome": "Outra", "telefone": "11999990000"}'::jsonb) $$, 'P0001',
  'Já existe um cliente com este telefone.', 'telefone repetido é recusado');
select lives_ok($$ insert into testes.ctx values ('joao', public.salvar_cliente('{"nome": "João"}'::jsonb)::text) $$, 'cliente sem telefone');
select is((select count(*)::int from public.buscar_clientes('maria')), 1, 'busca cliente pelo nome sem acento');
select is((select count(*)::int from public.buscar_clientes('99999')), 1, 'busca cliente pelo telefone');

select throws_ok($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('fiado'), 'valor', '19.90')))) $$,
  'P0001', 'Fiado precisa de cliente com telefone.', 'fiado sem cliente é recusado');
select throws_ok($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'cliente_id', testes.v('joao'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('fiado'), 'valor', '19.90')))) $$,
  'P0001', 'Fiado precisa de cliente com telefone.', 'fiado de cliente sem telefone é recusado');
insert into testes.ctx values ('v6', gen_random_uuid()::text);
select lives_ok($$ select public.finalizar_venda(jsonb_build_object('id', testes.v('v6'), 'cliente_id', testes.v('maria'), 'aceita_email', true,
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('fiado'), 'valor', '19.90')))) $$, 'venda fiado para cliente com telefone');
insert into testes.ctx select 'f1', id::text from public.fiados where venda_id = testes.v('v6');
select is((select vencimento from public.fiados where id = testes.v('f1')), (now() at time zone 'America/Sao_Paulo')::date + 30, 'vencimento padrão de 30 dias');
select is((select aceita_email from public.vendas where id = testes.v('v6')), true, 'consentimento de e-mail fica na venda');
select is((public.receber_fiado(testes.v('f1'), testes.v('dinheiro'), 10) ->> 'restante')::numeric, 9.90, 'recebimento parcial deixa o restante');
select throws_ok($$ select public.receber_fiado(testes.v('f1'), testes.v('dinheiro'), 50) $$, 'P0001', 'Valor inválido. Em aberto: R$ 9,90.',
  'não recebe mais que o aberto');

select testes.sair();
update public.fiados set vencimento = (now() at time zone 'America/Sao_Paulo')::date - 1 where id = testes.v('f1');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_like($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vC'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('fiado'), 'valor', '19.90')))) $$,
  '%fiado vencido%', 'cliente com fiado vencido precisa de liberação');
select is((select fiado_vencido from public.buscar_clientes('maria')), true, 'busca mostra o fiado vencido');

-- ---------------------------------------------------------------------------
-- Cancelamento
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.cancelar_venda(testes.v('v1'), 'Cliente desistiu') $$, '42501', NULL, 'caixa não cancela venda');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.cancelar_venda(testes.v('v1'), '') $$, 'P0001', 'Informe o motivo do cancelamento.', 'cancelamento exige motivo');
select lives_ok($$ select public.cancelar_venda(testes.v('v1'), 'Cliente desistiu') $$, 'gerente cancela a venda');
select is(testes.saldo('vA'), 8, 'cancelamento devolve o estoque');
select is((select count(*)::int from public.movimentos where origem_id = testes.v('v1') and tipo = 'devolucao'), 1, 'grava o movimento de devolução');
select throws_ok($$ select public.cancelar_venda(testes.v('v1'), 'De novo') $$, 'P0001', 'Esta venda já foi cancelada.', 'não cancela duas vezes');
select throws_ok($$ select public.cancelar_venda(testes.v('v6'), 'Teste') $$, 'P0001', 'O fiado desta venda já teve recebimento. Faça uma devolução.',
  'venda com fiado recebido não é cancelada');

-- ---------------------------------------------------------------------------
-- Fechamento do caixa
-- ---------------------------------------------------------------------------
-- Dinheiro: fundo 100 + 600 + 17,91 + 398 + 10 (fiado) − troco 20,20 − estorno 600 + troco estornado 20,20 = 525,91.
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((public.resumo_caixa() ->> 'dinheiro')::numeric, 525.91, 'esperado em dinheiro considera troco, fiado e estorno');
select throws_ok($$ select public.movimentar_caixa('sangria', 10000, 'Banco') $$, 'P0001', 'A sangria passa do dinheiro no caixa (R$ 525,91).',
  'sangria maior que o dinheiro é recusada');
select lives_ok($$ select public.movimentar_caixa('sangria', 50, 'Depósito no banco') $$, 'caixa faz sangria');
select is((select count(*)::int from public.vendas), 6, 'caixa vê as vendas do caixa aberto');
select is(public.fechar_caixa(470), '{"esperado": 475.91, "contado": 470.00, "diferenca": -5.91}'::jsonb, 'fechamento grava a diferença');
select is((select count(*)::int from public.vendas), 0, 'caixa não vê vendas de caixa fechado');
select is((select count(*)::int from public.caixas), 0, 'caixa não vê caixas fechados');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((select diferenca from public.caixas where tenant_id = testes.v('t1')), -5.91, 'dono vê a diferença do caixa');

-- ---------------------------------------------------------------------------
-- Configuração
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.configurar_pdv('{"limite_desconto": "50"}'::jsonb) $$, '42501', NULL, 'gerente não muda o limite');
select throws_ok(format($$ update public.formas_pagamento set taxa = 1 where id = %L $$, testes.v('pix')), '42501', NULL,
  'gerente não muda a taxa direto');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok(format($$ select public.configurar_pdv(jsonb_build_object('limite_desconto', '15',
  'taxas', jsonb_build_array(jsonb_build_object('id', %L, 'taxa', '0,99')))) $$, testes.v('pix')), 'dono configura limite e taxa');
select is((select taxa from public.formas_pagamento where id = testes.v('pix')), 0.99, 'taxa salva');

-- ---------------------------------------------------------------------------
-- Isolamento e anon
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select count(*)::int from public.vendas), 0, 'outro tenant não lê vendas');
select is((select count(*)::int from public.clientes), 0, 'outro tenant não lê clientes');
select is((select count(*)::int from public.fiados), 0, 'outro tenant não lê fiados');
select lives_ok($$ select public.abrir_caixa(0) $$, 'outro tenant abre o próprio caixa');
select throws_ok(format($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', %L, 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', %L, 'valor', '289.90')))) $$, testes.v('vA'), testes.v('dinheiro')),
  'P0001', 'Produto inativo ou sem preço.', 'outro tenant não vende produto alheio');

select testes.sair();
set local role anon;
select throws_ok($$ select public.finalizar_venda('{}'::jsonb) $$, '42501', NULL, 'anon não vende');
select throws_ok($$ select count(*) from public.vendas $$, '42501', NULL, 'anon não lê vendas');
reset role;

select * from finish();
rollback;
