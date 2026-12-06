-- Testes do M8 (painel, relatórios e reposição). Rodar com: npm test (supabase test db).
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
create function testes.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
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

-- Catálogo:
--   M: R$ 100, custo R$ 40 (margem de 60%).
--   S: R$ 50, sem custo.
--   X: R$ 30, custo R$ 10 (venda cancelada).
--   R: R$ 10, custo R$ 5, mínimo 5 (reposição).
--   P: R$ 20, custo R$ 8 (produto parado).
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.salvar_produto('{"nome": "Perfume Margem", "tipo": "perfume", "variacoes": [{"codigo": "M1", "preco_venda": "100", "custo": "40"}]}'::jsonb);
select public.salvar_produto('{"nome": "Sabonete Sem Custo", "tipo": "corpo", "variacoes": [{"codigo": "S1", "preco_venda": "50"}]}'::jsonb);
select public.salvar_produto('{"nome": "Creme Cancelado", "tipo": "corpo", "variacoes": [{"codigo": "X1", "preco_venda": "30", "custo": "10"}]}'::jsonb);
select public.salvar_produto('{"nome": "Colônia Repor", "tipo": "perfume", "variacoes": [{"codigo": "R1", "preco_venda": "10", "custo": "5"}]}'::jsonb);
select public.salvar_produto('{"nome": "Óleo Parado", "tipo": "corpo", "variacoes": [{"codigo": "P1", "preco_venda": "20", "custo": "8"}]}'::jsonb);
select testes.sair();
insert into testes.ctx select 'v' || codigo, id::text from public.variacoes where tenant_id = testes.v('t1');
insert into testes.ctx select 'loja', id::text from public.locais_estoque where tenant_id = testes.v('t1');
insert into testes.ctx select 'dinheiro', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'dinheiro';
insert into testes.ctx select 'pix', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'pix';
insert into testes.ctx select 'fiado', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'fiado';
update public.formas_pagamento set ativa = true where id = testes.v('fiado');
create function testes.categoria(p text) returns uuid language sql as $$ select id from public.categorias_despesa where tenant_id = testes.v('t1') and nome = p $$;
grant execute on all functions in schema testes to authenticated, anon;

select testes.entrar(testes.v('dono1'), testes.v('t1'));
insert into testes.ctx values ('dep', public.salvar_local('{"nome": "Depósito"}'::jsonb)::text);
select public.importar_contagem_inicial(testes.v('loja'), '[
  {"linha": 2, "codigo": "M1", "quantidade": "10"},
  {"linha": 3, "codigo": "S1", "quantidade": "10"},
  {"linha": 4, "codigo": "X1", "quantidade": "10"},
  {"linha": 5, "codigo": "R1", "quantidade": "12"},
  {"linha": 6, "codigo": "P1", "quantidade": "4"}]'::jsonb, true);
select public.importar_contagem_inicial(testes.v('dep'), '[{"linha": 2, "codigo": "R1", "quantidade": "4"}]'::jsonb, true);
select public.definir_minimo(testes.v('vR1'), 5);

-- ---------------------------------------------------------------------------
-- Vendas
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
insert into testes.ctx values ('maria', public.salvar_cliente('{"nome": "Maria Silva", "telefone": "11999990000"}'::jsonb)::text);
-- Hoje: M em dinheiro (R$ 100) e S no fiado (R$ 50).
select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vM1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '100'))));
select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vS1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('fiado'), 'valor', '50'))));
-- Hoje, cancelada: X (R$ 30).
insert into testes.ctx values ('vx', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('vx'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vX1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '30'))));
-- R: 10 unidades, levada para 10 dias atrás. P: 1 unidade, levada para 70 dias atrás.
insert into testes.ctx values ('vr', gen_random_uuid()::text), ('vp', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('vr'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vR1'), 'quantidade', 10)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '100'))));
select public.finalizar_venda(jsonb_build_object('id', testes.v('vp'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vP1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
-- Semana passada, antes do horário de agora: conta na comparação de hoje.
insert into testes.ctx values ('vsem', gen_random_uuid()::text), ('vdepois', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('vsem'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vM1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '100'))));
-- Semana passada, depois do horário de agora: não conta.
select public.finalizar_venda(jsonb_build_object('id', testes.v('vdepois'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vM1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '100'))));
-- Perda pendente registrada pelo caixa.
select public.registrar_perda(jsonb_build_object('id', gen_random_uuid(), 'variacao_id', testes.v('vX1'), 'quantidade', '1', 'motivo', 'quebrou'));

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.cancelar_venda(testes.v('vx'), 'Cliente desistiu');

-- Datas mexidas como administrador do banco.
select testes.sair();
update public.vendas set criada_em = now() - interval '10 days' where id = testes.v('vr');
update public.movimentos set quando = now() - interval '10 days' where origem_id = testes.v('vr');
update public.vendas set criada_em = now() - interval '70 days' where id = testes.v('vp');
update public.movimentos set quando = now() - interval '70 days' where origem_id = testes.v('vp');
update public.movimentos set quando = now() - interval '100 days' where variacao_id = testes.v('vP1') and tipo = 'contagem_inicial';
update public.vendas set criada_em = now() - interval '7 days' - interval '1 second' where id = testes.v('vsem');
update public.vendas set criada_em = now() - interval '7 days' + interval '1 second' where id = testes.v('vdepois');
update public.fiados set vencimento = testes.hoje() - 1 where cliente_id = testes.v('maria');
insert into public.despesas (id, tenant_id, loja_id, categoria_id, descricao, valor_previsto, vencimento, estado)
values
  ('00000000-0000-0000-0000-00000000d001', testes.v('t1'), testes.v('l1'), testes.categoria('Energia'), 'Luz', 150, testes.hoje() - 1, 'a_pagar'),
  ('00000000-0000-0000-0000-00000000d002', testes.v('t1'), testes.v('l1'), testes.categoria('Aluguel'), 'Aluguel', 2000, testes.hoje() + 3, 'a_pagar');

-- ---------------------------------------------------------------------------
-- Painel do dono
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono1'), testes.v('t1'));
create temp table p as select public.painel() as j;
grant select on p to authenticated;

select is((select (j -> 'hoje' ->> 'total')::numeric from p), 150.00, 'vendas de hoje: R$ 150, sem a cancelada');
select is((select (j -> 'hoje' ->> 'vendas')::int from p), 2, 'hoje: 2 vendas');
select is((select (j -> 'hoje' ->> 'ticket')::numeric from p), 75.00, 'ticket médio de hoje: R$ 75');
select is((select (j -> 'hoje' ->> 'lucro_bruto')::numeric from p), 110.00,
  'lucro bruto de hoje: 150 − custo 40 (item sem custo entra com zero)');
select is((select (j -> 'hoje_anterior' ->> 'total')::numeric from p), 100.00,
  'comparação de hoje: mesmo dia da semana passada, só até o horário de agora');
select is((select (j -> 'hoje' ->> 'sem_custo')::int from p), 1, 'conta o item vendido sem custo');
select ok((select jsonb_array_length(j -> 'grafico') >= 1 from p), 'gráfico traz os dias do mês');
select is((select (j -> 'grafico' -> -1 ->> 'total')::numeric from p), 150.00, 'último dia do gráfico é hoje');
select is((select (j -> 'caixa' ->> 'esquecido')::boolean from p), false, 'caixa aberto hoje não está esquecido');

select is((select (j -> 'atencao' ->> 'perdas_pendentes')::int from p), 1, 'atenção: perda pendente');
select is((select (j -> 'atencao' -> 'contas_vencidas' ->> 'valor')::numeric from p), 150.00, 'atenção: conta vencida');
select is((select (j -> 'atencao' -> 'contas_semana' ->> 'valor')::numeric from p), 2000.00, 'atenção: conta da semana');
select is((select (j -> 'atencao' -> 'fiados_vencidos' ->> 'valor')::numeric from p), 50.00, 'atenção: fiado vencido');
select is((select (j -> 'atencao' ->> 'abaixo_minimo')::int from p), 0, 'R tem 2 na loja e 4 no depósito: 6, acima do mínimo 5');
select is((select j -> 'top_produtos' -> 0 ->> 'variacao_id' from p), testes.t('vM1'), 'mais vendido do mês por valor');

-- Central de atenção da barra superior: as mesmas contagens do painel, em versão leve.
select is((public.central_atencao() ->> 'perdas_pendentes')::int, 1, 'central: perda pendente');
select is((public.central_atencao() -> 'contas_vencidas' ->> 'valor')::numeric, 150.00, 'central: conta vencida');
select is((public.central_atencao() -> 'fiados_vencidos' ->> 'quantidade')::int, 1, 'central: fiado vencido');
select is((public.central_atencao() ->> 'abaixo_minimo')::int, 0, 'central: nada abaixo do mínimo');
select ok(public.central_atencao() -> 'caixa_esquecido' = 'null'::jsonb, 'central: caixa aberto hoje não está esquecido');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((public.central_atencao() -> 'fiados_vencidos' ->> 'quantidade')::int, 1, 'central do caixa: fiado vencido');
select ok(not (public.central_atencao() ? 'perdas_pendentes'), 'central do caixa: sem perdas pendentes');
select ok(not (public.central_atencao() ? 'contas_vencidas'), 'central do caixa: sem contas da loja');
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((public.central_atencao() -> 'fiados_vencidos' ->> 'quantidade')::int, 0, 'central do outro tenant: sem fiados da loja 1');
select is((public.central_atencao() ->> 'perdas_pendentes')::int, 0, 'central do outro tenant: sem perdas da loja 1');
select testes.entrar(testes.v('dono1'), testes.v('t1'));

-- Resolver: aprovar a perda, pagar a conta vencida e receber o fiado. Os itens somem.
select public.decidir_perda((select id from public.perdas where variacao_id = testes.v('vX1')), true);
select public.pagar_despesa('00000000-0000-0000-0000-00000000d001', 150, testes.hoje(), testes.v('pix'));
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.receber_fiado((select id from public.fiados where cliente_id = testes.v('maria')), testes.v('pix'), 50);
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((public.painel() -> 'atencao' ->> 'perdas_pendentes')::int, 0, 'perda aprovada sai da atenção');
select is((public.painel() -> 'atencao' -> 'contas_vencidas' ->> 'quantidade')::int, 0, 'conta paga sai da atenção');
select is((public.painel() -> 'atencao' -> 'fiados_vencidos' ->> 'quantidade')::int, 0, 'fiado recebido sai da atenção');

-- ---------------------------------------------------------------------------
-- Ranking e margem
-- ---------------------------------------------------------------------------
select is((select valor from public.vendas_por_produto(testes.hoje(), testes.hoje()) where variacao_id = testes.v('vM1')), 100.00,
  'ranking: M vendeu R$ 100 hoje');
select is((select round((valor_com_custo - custo) / valor_com_custo * 100, 1) from public.vendas_por_produto(testes.hoje(), testes.hoje())
  where variacao_id = testes.v('vM1')), 60.0, 'margem de M: 60%');
select is((select quantidade_sem_custo from public.vendas_por_produto(testes.hoje(), testes.hoje()) where variacao_id = testes.v('vS1')), 1::bigint,
  'S vendido sem custo fica marcado');
select is((select valor_com_custo from public.vendas_por_produto(testes.hoje(), testes.hoje()) where variacao_id = testes.v('vS1')), 0::numeric,
  'S fica fora do total da margem');
select is((select count(*)::int from public.vendas_por_produto(testes.hoje(), testes.hoje()) where variacao_id = testes.v('vX1')), 0,
  'venda cancelada não entra no ranking');
select is((select count(*)::int from public.vendas_por_produto(testes.hoje(), testes.hoje(), 'perfume')), 1, 'filtro por tipo');
select is((select count(*)::int from public.vendas_por_produto(testes.hoje(), testes.hoje() - 1)), 0, 'período invertido não traz nada');

-- ---------------------------------------------------------------------------
-- Produtos parados
-- ---------------------------------------------------------------------------
select is((select saldo from public.produtos_parados(60) where variacao_id = testes.v('vP1')), 3::bigint,
  'P (saldo 3, última venda há 70 dias) está parado em 60 dias');
select is((select valor from public.produtos_parados(60) where variacao_id = testes.v('vP1')), 24.00, 'valor parado ao custo: 3 × 8');
select is((select count(*)::int from public.produtos_parados(90) where variacao_id = testes.v('vP1')), 0, 'P não está parado em 90 dias');
select is((select count(*)::int from public.produtos_parados(60) where variacao_id = testes.v('vX1')), 0, 'quem chegou agora não é parado');
select is((select count(*)::int from public.produtos_parados(60) where variacao_id = testes.v('vS1')), 0, 'produto recém-contado não é parado');

-- ---------------------------------------------------------------------------
-- Reposição
-- ---------------------------------------------------------------------------
select is((select sugerido from public.sugestao_reposicao(30) where variacao_id = testes.v('vR1')), 13::bigint,
  'mínimo 5, saldo 2 na loja, venda de 10 em 30 dias: sugestão 13');
select is((select transferir from public.sugestao_reposicao(30) where variacao_id = testes.v('vR1')), 4::bigint, 'transfere os 4 do depósito');
select is((select comprar from public.sugestao_reposicao(30) where variacao_id = testes.v('vR1')), 9::bigint, 'e compra 9');
select is((select count(*)::int from public.sugestao_reposicao(30) where variacao_id = testes.v('vP1')), 0, 'sem venda recente e sem mínimo: fora da reposição');

-- ---------------------------------------------------------------------------
-- Início do caixa
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((public.painel_caixa() -> 'minhas_vendas' ->> 'vendas')::int, 2, 'caixa vê as vendas que registrou hoje');
select is((public.painel_caixa() -> 'minhas_perdas' -> 0 ->> 'estado'), 'aprovada', 'caixa vê a perda que enviou e o estado');
select ok(public.painel_caixa() -> 'caixa' is not null, 'caixa vê o caixa aberto');

-- ---------------------------------------------------------------------------
-- Permissões, isolamento e anon
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.painel() $$, '42501', NULL, 'caixa não vê o painel completo');
select throws_ok($$ select * from public.vendas_por_produto(testes.hoje(), testes.hoje()) $$, '42501', NULL, 'caixa não vê ranking e margem');
select throws_ok($$ select * from public.produtos_parados(60) $$, '42501', NULL, 'caixa não vê produtos parados');
select throws_ok($$ select * from public.sugestao_reposicao(30) $$, '42501', NULL, 'caixa não vê a reposição');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select lives_ok($$ select public.painel() $$, 'gerente vê o painel');

select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((public.painel() -> 'hoje' ->> 'total')::numeric, 0::numeric, 'painel do outro tenant não traz vendas da loja 1');
select is((select count(*)::int from public.vendas_por_produto(testes.hoje() - 100, testes.hoje())), 0, 'ranking do outro tenant vazio');
select is((select count(*)::int from public.sugestao_reposicao(30)), 0, 'reposição do outro tenant vazia');

-- ---------------------------------------------------------------------------
-- Aviso de vendas (cifrão na barra superior)
-- ---------------------------------------------------------------------------
select testes.sair();
insert into testes.ctx select 'vendas_hoje', count(*)::text from public.vendas
  where loja_id = testes.v('l1') and estado = 'concluida'
    and criada_em >= (testes.hoje()::timestamp at time zone 'America/Sao_Paulo');
-- Uma venda de hoje passa a ser do gerente, para o caixa ter venda de colega.
insert into testes.ctx select 'vger', id::text from public.vendas
  where loja_id = testes.v('l1') and estado = 'concluida'
    and criada_em >= (testes.hoje()::timestamp at time zone 'America/Sao_Paulo')
  order by numero limit 1;
update public.vendas set registrada_por = testes.v('gerente1'), vendedor_usuario_id = testes.v('gerente1') where id = testes.v('vger');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select ok(testes.t('vendas_hoje')::int > 0, 'cenário tem vendas concluídas hoje');
select is((public.vendas_novas() ->> 'novas')::int, testes.t('vendas_hoje')::int,
  'primeiro acesso do dono: conta só as vendas concluídas de hoje');
select ok(jsonb_array_length(public.vendas_recentes() -> 'vendas') between 1 and 5, 'lista traz até 5 vendas');
select ok((public.vendas_recentes() -> 'vendas' -> 0) ? 'valor', 'dono vê o valor da venda');
select ok((public.vendas_recentes() -> 'hoje') ? 'total', 'dono vê o total de hoje');
select is((public.vendas_recentes() -> 'vendas' -> 0 ->> 'nova')::boolean, true, 'venda ainda não vista vem marcada como nova');
select lives_ok($$ select public.marcar_vendas_vistas() $$, 'dono marca as vendas como vistas');
select is((public.vendas_novas() ->> 'novas')::int, 0, 'depois de abrir o cifrão, o número zera');
select is((select count(*)::int from public.vendas_vistas), 1, 'dono lê a própria última olhada');

select testes.sair();
update public.vendas set criada_em = now() + interval '1 minute' where id = testes.v('vger');
update public.vendas set criada_em = now() + interval '1 minute' where id = testes.v('vx');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((public.vendas_novas() ->> 'novas')::int, 1, 'venda que chega depois da olhada conta; a cancelada não');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((public.vendas_novas() ->> 'novas')::int, 1, 'caixa conta só a venda do colega, não as próprias');
select is((public.vendas_recentes() -> 'vendas' -> 0 ->> 'id')::uuid, testes.v('vger'), 'lista do caixa traz a venda do colega');
select is(jsonb_array_length(public.vendas_recentes() -> 'vendas'), 1, 'lista do caixa não traz as vendas dele');
select ok(not ((public.vendas_recentes() -> 'vendas' -> 0) ? 'valor'), 'caixa não vê o valor da venda');
select ok(not ((public.vendas_recentes() -> 'hoje') ? 'total'), 'caixa não vê o total de hoje');
select is((select count(*)::int from public.vendas_vistas), 0, 'caixa não lê a última olhada do dono');
select throws_ok($$ insert into public.vendas_vistas (tenant_id, loja_id, usuario_id) values (testes.v('t1'), testes.v('l1'), testes.v('caixa1')) $$,
  '42501', NULL, 'ninguém grava a última olhada direto na tabela');

select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((public.vendas_novas() ->> 'novas')::int, 0, 'outro tenant não conta as vendas da loja 1');
select is(jsonb_array_length(public.vendas_recentes() -> 'vendas'), 0, 'outro tenant não vê as vendas da loja 1');

select testes.sair();
set local role anon;
select throws_ok($$ select public.painel() $$, '42501', NULL, 'anon não vê o painel');
select throws_ok($$ select public.central_atencao() $$, '42501', NULL, 'anon não vê a central de atenção');
select throws_ok($$ select public.vendas_novas() $$, '42501', NULL, 'anon não vê as vendas novas');
select throws_ok($$ select public.vendas_recentes() $$, '42501', NULL, 'anon não vê as vendas recentes');
select throws_ok($$ select public.marcar_vendas_vistas() $$, '42501', NULL, 'anon não marca vendas vistas');
select throws_ok($$ select * from public.vendas_vistas $$, '42501', NULL, 'anon não lê a última olhada');
select throws_ok($$ select * from public.sugestao_reposicao(30) $$, '42501', NULL, 'anon não vê a reposição');
reset role;

select * from finish();
rollback;
