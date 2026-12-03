-- Testes de RLS e regras do M3 (estoque). Rodar com: npm test (supabase test db).
-- Cenário: loja 1 com dono, gerente e caixa; loja 2 com dono.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Auxiliares (iguais aos do M1 e M2)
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

-- Catálogo: A (custo 100), B (sem custo), C (sem custo).
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.salvar_produto('{
  "marca": "Maison Teste", "nome": "Água de Rosas", "tipo": "perfume", "concentracao": "edp",
  "variacoes": [
    {"volume": "50", "ean": "4006381333931", "preco_venda": "289.90", "custo": "100"},
    {"volume": "100", "codigo": "SC1", "preco_venda": "399.90"}
  ]}'::jsonb);
select public.salvar_produto('{"nome": "Sabonete", "tipo": "corpo", "variacoes": [{"codigo": "SC2", "preco_venda": "19.90"}]}'::jsonb);
select testes.sair();
insert into testes.ctx select 'vA', id::text from public.variacoes where tenant_id = testes.v('t1') and ean = '4006381333931';
insert into testes.ctx select 'vB', id::text from public.variacoes where tenant_id = testes.v('t1') and codigo = 'SC1';
insert into testes.ctx select 'vC', id::text from public.variacoes where tenant_id = testes.v('t1') and codigo = 'SC2';

-- ---------------------------------------------------------------------------
-- Locais
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from public.locais_estoque where tenant_id = testes.v('t1') and nome = 'Loja' and vende and padrao),
  1, 'loja nova nasce com o local "Loja", padrão e que vende');
insert into testes.ctx select 'loja', id::text from public.locais_estoque where tenant_id = testes.v('t1');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$ select public.salvar_local('{"nome": "Depósito"}'::jsonb) $$, '42501', NULL, 'caixa não cria local');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.salvar_local('{"nome": "Depósito"}'::jsonb) $$, '42501', NULL, 'gerente não cria local');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok($$ insert into testes.ctx values ('dep', public.salvar_local('{"nome": "Depósito"}'::jsonb)::text) $$, 'dono cria o Depósito');
select throws_ok($$ select public.salvar_local('{"nome": "depósito"}'::jsonb) $$, 'P0001', 'Já existe um local com este nome.', 'nome de local repetido é recusado');
select throws_ok(format($$ select public.salvar_local(jsonb_build_object('id', %L, 'nome', 'Loja', 'vende', true, 'ativo', false)) $$, testes.v('loja')),
  'P0001', 'Um local inativo não pode vender.', 'local que vende não pode ser inativado');

-- ---------------------------------------------------------------------------
-- Contagem inicial por planilha
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is(
  (public.importar_contagem_inicial(testes.v('loja'), '[
    {"linha": 2, "codigo": "4006381333931", "quantidade": "10"},
    {"linha": 3, "codigo": "XXX", "quantidade": "5"},
    {"linha": 4, "codigo": "4006381333931", "quantidade": "3"},
    {"linha": 5, "codigo": "SC1", "quantidade": "abc"}
  ]'::jsonb, false) - 'erros' - 'contagem_id'),
  '{"validas": 1, "unidades": 10}'::jsonb, 'prévia da contagem inicial conta só a linha válida');
select is(
  jsonb_array_length(public.importar_contagem_inicial(testes.v('loja'), '[
    {"linha": 2, "codigo": "4006381333931", "quantidade": "10"},
    {"linha": 3, "codigo": "XXX", "quantidade": "5"},
    {"linha": 4, "codigo": "4006381333931", "quantidade": "3"},
    {"linha": 5, "codigo": "SC1", "quantidade": "abc"}
  ]'::jsonb, false) -> 'erros'), 3, 'prévia devolve as três linhas com erro');
select is((select count(*)::int from public.saldos where variacao_id = testes.v('vA')), 0, 'prévia não mexe no saldo');

select lives_ok($$
  select public.importar_contagem_inicial(testes.v('loja'), '[{"linha": 2, "codigo": "4006381333931", "quantidade": "10"}]'::jsonb, true, 'contagem.csv')
$$, 'gerente confirma a contagem inicial');
select is((select quantidade from public.saldos where variacao_id = testes.v('vA') and local_id = testes.v('loja')), 10, 'saldo vai para o contado');
select is((select count(*)::int from public.movimentos where variacao_id = testes.v('vA') and tipo = 'contagem_inicial'), 1, 'grava movimento de contagem inicial');
select is(
  public.importar_contagem_inicial(testes.v('loja'), '[{"linha": 2, "codigo": "4006381333931", "quantidade": "10"}]'::jsonb, false) #>> '{erros,0,mensagem}',
  'Já teve contagem inicial neste local. Use ajuste.', 'segunda contagem inicial no mesmo local é recusada');

-- ---------------------------------------------------------------------------
-- Entrada e custo médio
-- ---------------------------------------------------------------------------
select lives_ok(format($$
  insert into testes.ctx values ('e1', public.registrar_entrada(jsonb_build_object(
    'id', gen_random_uuid(), 'fornecedor', 'Distribuidora', 'itens', jsonb_build_array(
      jsonb_build_object('variacao_id', %L, 'quantidade', '10', 'custo', '120')
    )))::text)
$$, testes.v('vA')), 'gerente registra entrada');
select is((select quantidade from public.saldos where variacao_id = testes.v('vA') and local_id = testes.v('loja')), 20, 'entrada soma no saldo');
select is((select custo from public.variacoes_custo where variacao_id = testes.v('vA')), 110.00, 'custo médio: (10 × 100 + 10 × 120) ÷ 20 = 110');
select is((select total from public.entradas where id = testes.v('e1')), 1200.00, 'entrada guarda o total');
select is((select count(*)::int from public.historico_precos where variacao_id = testes.v('vA') and campo = 'custo'), 1, 'custo médio novo grava histórico');

select throws_ok(format($$
  select public.registrar_entrada(jsonb_build_object('id', gen_random_uuid(), 'itens', jsonb_build_array(
    jsonb_build_object('variacao_id', %L, 'quantidade', '4'))))
$$, testes.v('vB')), 'P0001', 'Informe o custo.', 'produto sem custo exige custo na entrada');
select throws_ok(format($$
  select public.registrar_entrada(jsonb_build_object('id', %L, 'itens', jsonb_build_array(
    jsonb_build_object('variacao_id', %L, 'quantidade', '1', 'custo', '1'))))
$$, testes.v('e1'), testes.v('vA')), 'P0001', 'Esta entrada já foi registrada.', 'entrada com o mesmo id não duplica');
select throws_ok(format($$
  select public.registrar_entrada(jsonb_build_object('id', gen_random_uuid(), 'itens', jsonb_build_array(
    jsonb_build_object('variacao_id', %L, 'quantidade', '0', 'custo', '1'))))
$$, testes.v('vA')), 'P0001', 'Quantidade inválida.', 'quantidade zero é recusada');
select lives_ok(format($$
  insert into testes.ctx values ('e2', public.registrar_entrada(jsonb_build_object('id', gen_random_uuid(), 'itens', jsonb_build_array(
    jsonb_build_object('variacao_id', %L, 'quantidade', '4', 'custo', '50,00'))))::text)
$$, testes.v('vB')), 'entrada com custo em vírgula');
select is((select custo from public.variacoes_custo where variacao_id = testes.v('vB')), 50.00, 'sem custo anterior, o custo é o da entrada');

-- ---------------------------------------------------------------------------
-- Caixa: só leitura do local que vende, sem custo
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok(format($$
  select public.registrar_entrada(jsonb_build_object('id', gen_random_uuid(), 'itens', jsonb_build_array(
    jsonb_build_object('variacao_id', %L, 'quantidade', '1', 'custo', '1'))))
$$, testes.v('vA')), '42501', NULL, 'caixa não registra entrada');
select throws_ok(format($$ select public.ajustar_estoque(%L, null, 1, 'teste') $$, testes.v('vA')), '42501', NULL, 'caixa não ajusta');
select throws_ok(format($$ select public.transferir_estoque(%L, %L, %L, 1) $$, testes.v('vA'), testes.v('loja'), testes.v('dep')),
  '42501', NULL, 'caixa não transfere');
select throws_ok($$ insert into public.saldos (variacao_id, local_id, tenant_id, loja_id, quantidade)
  values (testes.v('vA'), testes.v('loja'), testes.v('t1'), testes.v('l1'), 999) $$, '42501', NULL, 'caixa não escreve saldo direto');
select is((select count(*)::int from public.movimentos), 0, 'caixa não lê movimentos');
select is((select count(*)::int from public.entradas), 0, 'caixa não lê entradas');
select is((select custo from public.buscar_variacoes('4006381333931')), null, 'caixa não vê custo na busca');
select is((select quantidade from public.buscar_estoque('4006381333931')), 20::bigint, 'caixa vê o saldo do local que vende');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ update public.saldos set quantidade = 999 $$, '42501', NULL, 'gerente também não escreve saldo direto');
select throws_ok($$ delete from public.movimentos $$, '42501', NULL, 'ninguém apaga movimento');

-- ---------------------------------------------------------------------------
-- Transferência e ajuste
-- ---------------------------------------------------------------------------
select lives_ok(format($$ select public.transferir_estoque(%L, %L, %L, 5) $$, testes.v('vA'), testes.v('loja'), testes.v('dep')),
  'gerente transfere 5 para o depósito');
select is((select quantidade from public.saldos where variacao_id = testes.v('vA') and local_id = testes.v('loja')), 15, 'origem fica com 15');
select is((select quantidade from public.saldos where variacao_id = testes.v('vA') and local_id = testes.v('dep')), 5, 'destino fica com 5');
select is((select custo from public.variacoes_custo where variacao_id = testes.v('vA')), 110.00, 'transferência não muda o custo');
select throws_like(format($$ select public.transferir_estoque(%L, %L, %L, 50) $$, testes.v('vA'), testes.v('loja'), testes.v('dep')),
  'Saldo insuficiente%', 'transferir mais que o saldo é recusado');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select count(*)::int from public.saldos where variacao_id = testes.v('vA')), 1, 'caixa não vê o saldo do depósito');
select is((select quantidade from public.buscar_estoque('4006381333931')), 15::bigint, 'total do caixa é só do local que vende');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok(format($$ select public.ajustar_estoque(%L, %L, 14, '') $$, testes.v('vA'), testes.v('loja')),
  'P0001', 'Informe o motivo do ajuste.', 'ajuste sem motivo é recusado');
select is(public.ajustar_estoque(testes.v('vA'), testes.v('loja'), 14, 'Frasco quebrado na vitrine'), 14, 'ajuste leva o saldo a 14');
select is((select quantidade from public.movimentos where variacao_id = testes.v('vA') and tipo = 'ajuste'), -1, 'ajuste grava a diferença');
select lives_ok(format($$ select public.ajustar_estoque(%L, %L, 3, 'Achado no estoque') $$, testes.v('vC'), testes.v('loja')),
  'ajuste funciona em produto sem custo');

-- Local com saldo não inativa; marcar outro para vender tira a marca do anterior.
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok(format($$ select public.salvar_local(jsonb_build_object('id', %L, 'nome', 'Depósito', 'ativo', false)) $$, testes.v('dep')),
  'P0001', 'Transfira ou ajuste o saldo antes de inativar o local.', 'local com saldo não é inativado');
select throws_ok(format($$ select public.salvar_local(jsonb_build_object('id', %L, 'nome', 'Loja', 'vende', false)) $$, testes.v('loja')),
  'P0001', 'A loja precisa de um local que vende. Marque outro local para vender.', 'o único local que vende não deixa de vender sozinho');

-- ---------------------------------------------------------------------------
-- Perdas
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select lives_ok(format($$
  insert into testes.ctx values ('pc', public.registrar_perda(jsonb_build_object(
    'id', gen_random_uuid(), 'variacao_id', %L, 'quantidade', '2', 'motivo', 'quebrou'))::text)
$$, testes.v('vA')), 'caixa registra perda');
select is((select quantidade from public.buscar_estoque('4006381333931')), 14::bigint, 'perda pendente não mexe no estoque');
select throws_ok(format($$ select public.registrar_perda(jsonb_build_object(
    'id', gen_random_uuid(), 'variacao_id', %L, 'quantidade', '1', 'motivo', 'outro')) $$, testes.v('vA')),
  'P0001', 'Descreva o que aconteceu.', 'motivo "outro" exige observação');
select throws_ok($$ select public.decidir_perda(testes.v('pc'), true) $$, '42501', NULL, 'caixa não aprova perda');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select lives_ok(format($$
  insert into testes.ctx values ('pg', public.registrar_perda(jsonb_build_object(
    'id', gen_random_uuid(), 'variacao_id', %L, 'quantidade', '1', 'motivo', 'venceu'))::text)
$$, testes.v('vA')), 'gerente registra perda');
select throws_ok($$ select public.decidir_perda(testes.v('pg'), true) $$, '42501',
  'Quem registrou a perda não pode aprovar nem recusar. Peça ao dono ou a outro gerente.', 'gerente não aprova a própria perda');
select throws_ok($$ select public.decidir_perda(testes.v('pc'), false, '') $$, 'P0001', 'Informe o motivo da recusa.', 'recusa sem motivo é recusada');
select lives_ok($$ select public.decidir_perda(testes.v('pc'), true) $$, 'gerente aprova a perda do caixa');
select is((select quantidade from public.saldos where variacao_id = testes.v('vA') and local_id = testes.v('loja')), 12, 'perda aprovada baixa o estoque');
select is((select valor_total from public.perdas_valores where perda_id = testes.v('pc')), 220.00, 'valor da perda: 2 × custo 110');
select is((select competencia from public.perdas_valores where perda_id = testes.v('pc')),
  date_trunc('month', now() at time zone 'America/Sao_Paulo')::date, 'perda entra no DRE no mês da aprovação');
select throws_ok($$ select public.decidir_perda(testes.v('pc'), false, 'engano') $$, 'P0001', 'Esta perda já foi decidida.', 'perda decidida não muda');

select lives_ok(format($$
  insert into testes.ctx values ('psc', public.registrar_perda(jsonb_build_object(
    'id', gen_random_uuid(), 'variacao_id', %L, 'quantidade', '1', 'motivo', 'estragou'))::text)
$$, testes.v('vC')), 'gerente registra perda de produto sem custo');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok($$ select public.decidir_perda(testes.v('pg'), true) $$, 'dono aprova a perda do gerente');
select throws_ok($$ select public.decidir_perda(testes.v('psc'), true) $$, 'P0001',
  'Cadastre o custo do produto antes de aprovar a perda.', 'perda de produto sem custo não é aprovada');
-- Perda maior que o saldo é aprovada e deixa o saldo negativo (regra de 02/12/2026).
select lives_ok(format($$
  insert into testes.ctx values ('pneg', public.registrar_perda(jsonb_build_object(
    'id', gen_random_uuid(), 'variacao_id', %L, 'quantidade', '10', 'motivo', 'quebrou'))::text)
$$, testes.v('vB')), 'dono registra perda maior que o saldo');
select lives_ok($$ select public.decidir_perda(testes.v('pneg'), true) $$, 'perda maior que o saldo é aprovada');
select is((select quantidade from public.saldos where variacao_id = testes.v('vB') and local_id = testes.v('loja')), -6,
  'saldo fica negativo: 4 − 10');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select count(*)::int from public.perdas), 1, 'caixa vê só as próprias perdas');
select is((select count(*)::int from public.perdas_valores), 0, 'caixa não vê valor de perda');

-- ---------------------------------------------------------------------------
-- Cancelamento de entrada
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select lives_ok($$ select public.cancelar_entrada(testes.v('e1'), 'Nota lançada em duplicidade') $$, 'gerente cancela entrada');
select is((select quantidade from public.saldos where variacao_id = testes.v('vA') and local_id = testes.v('loja')), 1, 'cancelamento tira as 10 unidades');
select is((select custo from public.variacoes_custo where variacao_id = testes.v('vA')), 110.00, 'cancelamento não recalcula o custo médio');
select throws_ok($$ select public.cancelar_entrada(testes.v('e1'), 'de novo') $$, 'P0001', 'Esta entrada já foi cancelada.', 'entrada cancelada não cancela de novo');
select public.ajustar_estoque(testes.v('vB'), testes.v('loja'), 1, 'Conferência');
select throws_like($$ select public.cancelar_entrada(testes.v('e2'), 'Teste de saldo') $$, 'Saldo insuficiente%', 'cancelar sem saldo suficiente é recusado');

-- ---------------------------------------------------------------------------
-- Contagem periódica
-- ---------------------------------------------------------------------------
select lives_ok($$ insert into testes.ctx values ('c1', public.abrir_contagem(testes.v('loja'), 'periodica')::text) $$, 'gerente abre contagem');
select throws_ok($$ select public.abrir_contagem(testes.v('loja'), 'periodica') $$, 'P0001', 'Já existe uma contagem aberta neste local.', 'só uma contagem aberta por local');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((public.registrar_leitura(testes.v('c1'), '4006381333931') ->> 'contado')::int, 1, 'caixa bipa uma unidade');
select is((public.registrar_leitura(testes.v('c1'), '4006381333931') ->> 'contado')::int, 2, 'segunda leitura soma');
select throws_ok($$ select public.registrar_leitura(testes.v('c1'), '0000') $$, 'P0001', 'Código não encontrado no catálogo.', 'código desconhecido é avisado');
select is((select saldo_sistema from public.contagens_itens where contagem_id = testes.v('c1')), null, 'caixa não vê saldo do sistema na contagem');
select throws_ok($$ select public.fechar_contagem(testes.v('c1'), true) $$, '42501', NULL, 'caixa não fecha contagem');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
-- Sistema: A = 1 (contado 2, sobra 1), B = 1 (não lido, falta 1), C = 3 (não lido, falta 3).
select is((public.fechar_contagem(testes.v('c1'), false) ->> 'nao_lidos')::int, 2, 'prévia conta os não lidos');
select is(jsonb_array_length(public.fechar_contagem(testes.v('c1'), false) -> 'itens'), 3, 'prévia lista as três diferenças');
select is((public.fechar_contagem(testes.v('c1'), false) ->> 'valor_falta')::numeric, 50.00, 'falta valorada pelo custo (C sem custo fica fora)');
select is((public.fechar_contagem(testes.v('c1'), false) ->> 'sem_custo')::int, 1, 'prévia avisa o item sem custo');
select is((select quantidade from public.saldos where variacao_id = testes.v('vA') and local_id = testes.v('loja')), 1, 'prévia não mexe no saldo');
select lives_ok($$ select public.fechar_contagem(testes.v('c1'), true) $$, 'gerente fecha a contagem');
select is((select quantidade from public.saldos where variacao_id = testes.v('vA') and local_id = testes.v('loja')), 2, 'sobra vira ajuste positivo');
select is((select quantidade from public.saldos where variacao_id = testes.v('vB') and local_id = testes.v('loja')), 0, 'não lido conta como zero');
select is((select count(*)::int from public.movimentos where origem_id = testes.v('c1') and tipo = 'ajuste'), 3, 'cada diferença é um ajuste');
select throws_ok($$ select public.fechar_contagem(testes.v('c1'), true) $$, 'P0001', 'Esta contagem não está aberta.', 'contagem fechada não reabre');

-- Contagem inicial pela tela: não repete variação já contada no local.
select lives_ok($$ insert into testes.ctx values ('c2', public.abrir_contagem(testes.v('loja'), 'inicial')::text) $$, 'abre contagem inicial');
select throws_like($$ select public.registrar_leitura(testes.v('c2'), '4006381333931') $$, 'Este produto já teve contagem inicial%',
  'contagem inicial não repete variação');
select is((public.registrar_leitura(testes.v('c2'), 'sc2', null, 5) ->> 'contado')::int, 5, 'quantidade digitada e código sem diferenciar maiúsculas');
select lives_ok($$ select public.fechar_contagem(testes.v('c2'), true) $$, 'fecha contagem inicial');
select is((select quantidade from public.saldos where variacao_id = testes.v('vC') and local_id = testes.v('loja')), 5, 'contagem inicial leva o saldo ao contado');

-- ---------------------------------------------------------------------------
-- Estoque mínimo, resumo e checklist
-- ---------------------------------------------------------------------------
select lives_ok($$ select public.definir_minimo(testes.v('vA'), 10) $$, 'gerente define estoque mínimo');
select is((select count(*)::int from public.buscar_estoque(null, null, null, 'abaixo_minimo')), 1, 'filtro abaixo do mínimo');
select is((select abaixo_minimo from public.resumo_estoque()), 1::bigint, 'resumo conta abaixo do mínimo');
select is((public.checklist_ativacao() ->> 'estoque_contado')::boolean, true, 'checklist: estoque contado');

-- ---------------------------------------------------------------------------
-- Isolamento entre tenants e anon
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select count(*)::int from public.saldos), 0, 'outro tenant não lê saldos');
select is((select count(*)::int from public.movimentos), 0, 'outro tenant não lê movimentos');
select is((select count(*)::int from public.locais_estoque), 1, 'outro tenant só vê o próprio local');
select throws_ok(format($$ select public.ajustar_estoque(%L, null, 100, 'invasão') $$, testes.v('vA')), 'P0001', 'Produto não encontrado.',
  'outro tenant não ajusta variação alheia');
select throws_ok(format($$ select public.registrar_leitura(%L, '4006381333931') $$, testes.v('c1')), 'P0001', 'Esta contagem não está aberta.',
  'outro tenant não bipa em contagem alheia');
select is((public.checklist_ativacao() ->> 'estoque_contado')::boolean, false, 'checklist do outro tenant: sem estoque');

select testes.sair();
set local role anon;
select throws_ok($$ select public.registrar_entrada('{}'::jsonb) $$, '42501', NULL, 'anon não chama funções de estoque');
select throws_ok($$ select count(*) from public.saldos $$, '42501', NULL, 'anon não lê saldos');
reset role;

select * from finish();
rollback;
