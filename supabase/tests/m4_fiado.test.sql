-- Testes do controle de fiado (M4). Rodar com: npm test (supabase test db).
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
select public.salvar_produto('{"nome": "Perfume Azul", "tipo": "perfume", "variacoes": [{"codigo": "A1", "preco_venda": "100", "custo": "40"}]}'::jsonb);
select public.salvar_produto('{"nome": "Sabonete Rosa", "tipo": "corpo", "variacoes": [{"codigo": "B1", "preco_venda": "20"}]}'::jsonb);
select testes.sair();
insert into testes.ctx select 'v' || codigo, id::text from public.variacoes where tenant_id = testes.v('t1');
insert into testes.ctx select 'loja', id::text from public.locais_estoque where tenant_id = testes.v('t1');
insert into testes.ctx select 'dinheiro', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'dinheiro';
update public.lojas set telefone = '1133334444', cidade = 'São Paulo', uf = 'SP', logradouro = 'Rua A', numero = '10' where id = testes.v('l1');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.importar_contagem_inicial(testes.v('loja'), '[
  {"linha": 2, "codigo": "A1", "quantidade": "10"},
  {"linha": 3, "codigo": "B1", "quantidade": "10"}]'::jsonb, true);

select testes.sair();
insert into testes.ctx select 'fiado', id::text from public.formas_pagamento where tenant_id = testes.v('t1') and tipo = 'fiado';
update public.formas_pagamento set ativa = true where id = testes.v('fiado');
create function testes.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function testes.vender_fiado(p_chave text, p_cliente text, p_variacao text, p_valor numeric)
returns void language plpgsql as $$
begin
  insert into testes.ctx values (p_chave, gen_random_uuid()::text);
  perform public.finalizar_venda(jsonb_build_object('id', testes.v(p_chave), 'cliente_id', testes.v(p_cliente),
    'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v(p_variacao), 'quantidade', 1)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('fiado'), 'valor', p_valor::text))));
end $$;
create function testes.fiado(p_venda text) returns uuid language sql stable as $$
  select id from public.fiados where venda_id = testes.v(p_venda) $$;
grant execute on all functions in schema testes to authenticated, anon;

-- ---------------------------------------------------------------------------
-- Cenário: Maria com três fiados (vencido há 45 dias, há 5 dias e a vencer em 3);
-- João com um fiado que vence em 20 dias.
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
insert into testes.ctx values ('maria', public.salvar_cliente('{"nome": "Maria Silva", "telefone": "11999990000"}'::jsonb)::text);
insert into testes.ctx values ('joao', public.salvar_cliente('{"nome": "João Lima", "telefone": "11988880000"}'::jsonb)::text);
insert into testes.ctx values ('ana', public.salvar_cliente('{"nome": "Ana Sem Fiado", "telefone": "11977770000"}'::jsonb)::text);
select testes.vender_fiado('vA', 'maria', 'vA1', 100);
select testes.vender_fiado('vB', 'maria', 'vA1', 100);
select testes.vender_fiado('vC', 'maria', 'vB1', 20);
select testes.vender_fiado('vJ', 'joao', 'vB1', 20);
select testes.sair();
update public.fiados set vencimento = testes.hoje() - 45 where id = testes.fiado('vA');
update public.fiados set vencimento = testes.hoje() - 5 where id = testes.fiado('vB');
update public.fiados set vencimento = testes.hoje() + 3 where id = testes.fiado('vC');
update public.fiados set vencimento = testes.hoje() + 20 where id = testes.fiado('vJ');
-- O caixa não lê pelo RLS vendas de caixas já fechados: a venda vA passa para um caixa antigo, fechado.
insert into testes.ctx values ('caixa_antigo', gen_random_uuid()::text);
insert into public.caixas (id, tenant_id, loja_id, aberto_por, fundo, estado, aberto_em, fechado_em)
select testes.v('caixa_antigo'), tenant_id, loja_id, aberto_por, 0, 'fechado', now() - interval '45 days', now() - interval '45 days'
from public.caixas where loja_id = testes.v('l1') limit 1;
update public.vendas set caixa_id = testes.v('caixa_antigo') where id = testes.v('vA');

-- ---------------------------------------------------------------------------
-- Lista
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(jsonb_array_length(public.lista_fiados()), 4, 'lista traz os quatro fiados em aberto');
select is(public.lista_fiados() -> 0 ->> 'id', testes.fiado('vA')::text, 'o mais atrasado vem primeiro');
select is((public.lista_fiados() -> 0 ->> 'dias')::int, 45, 'dias de atraso');
select isnt(public.lista_fiados() -> 0 ->> 'numero', null, 'o caixa vê o número da venda de caixa fechado');
select is((select count(*)::int from public.vendas where id = testes.v('vA')), 0, 'pelo RLS o caixa não lê essa venda');
select throws_ok($$ select public.fiados_resumo() $$, '42501', null, 'caixa não vê os totais');
select throws_ok($$ select public.fiados_recebidos(testes.hoje(), testes.hoje()) $$, '42501', null, 'caixa não vê os recebidos');

-- ---------------------------------------------------------------------------
-- Totais e faixas
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is((public.fiados_resumo() ->> 'a_receber')::numeric, 240.00, 'a receber soma tudo em aberto');
select is((public.fiados_resumo() ->> 'vencido')::numeric, 200.00, 'vencido');
select is((public.fiados_resumo() ->> 'clientes_vencidos')::int, 1, 'clientes com vencido');
select is((public.fiados_resumo() ->> 'vence_7')::numeric, 20.00, 'vence em 7 dias');
select is((public.fiados_resumo() -> 'faixas' ->> 'd31_60')::numeric, 100.00, 'vencido há 45 dias cai em 31 a 60');
select is((public.fiados_resumo() -> 'faixas' ->> 'd1_30')::numeric, 100.00, 'vencido há 5 dias cai em 1 a 30');
select is((public.fiados_resumo() -> 'faixas' ->> 'a_vencer')::numeric, 40.00, 'a vencer');
select is((public.fiados_resumo() ->> 'recebido_mes')::numeric, 0.00, 'nada recebido ainda');

-- ---------------------------------------------------------------------------
-- Cobrança
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select lives_ok($$ select public.registrar_cobranca_fiado(testes.v('maria')) $$, 'caixa registra a cobrança');
select is((select count(*)::int from public.fiados_cobrancas where cliente_id = testes.v('maria')), 1, 'cobrança gravada');
select is((select cardinality(fiados) from public.fiados_cobrancas where cliente_id = testes.v('maria')), 3, 'com os três fiados da Maria');
select isnt((select x ->> 'cobrado_em' from jsonb_array_elements(public.lista_fiados()) x where x ->> 'id' = testes.fiado('vA')::text), null,
  'lista mostra quando foi cobrado');
select is((select x ->> 'cobrado_em' from jsonb_array_elements(public.lista_fiados()) x where x ->> 'id' = testes.fiado('vJ')::text), null,
  'quem não foi cobrado fica sem data');
select throws_ok($$ select public.registrar_cobranca_fiado(testes.v('ana')) $$, 'P0001', 'Este cliente não tem fiado em aberto.',
  'cliente sem fiado não é cobrado');

-- ---------------------------------------------------------------------------
-- Receber tudo
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.receber_fiados_cliente(testes.v('maria'), testes.v('dinheiro'), 500) $$, 'P0001',
  'Valor inválido. Em aberto: R$ 220,00.', 'não recebe mais que o total');
select throws_ok($$ select public.receber_fiados_cliente(testes.v('maria'), testes.v('fiado'), 10) $$, 'P0001',
  'Escolha como o cliente pagou.', 'fiado não paga fiado');
select is(public.receber_fiados_cliente(testes.v('maria'), testes.v('dinheiro'), 120), '{"quitados": 1, "restante": 100.00}'::jsonb,
  'R$ 120 quita o mais antigo e sobra R$ 100');
select is((select estado from public.fiados where id = testes.fiado('vA')), 'recebido', 'o mais antigo fica recebido');
select is((select recebido from public.fiados where id = testes.fiado('vB')), 20.00, 'o seguinte recebe os R$ 20');
select is((select recebido from public.fiados where id = testes.fiado('vC')), 0.00, 'o mais novo não é tocado');
select is((select count(*)::int from public.fiados_recebimentos fr join public.fiados f on f.id = fr.fiado_id where f.cliente_id = testes.v('maria')),
  2, 'dois recebimentos no caixa');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is((public.fiados_resumo() ->> 'recebido_mes')::numeric, 120.00, 'recebido no mês');
select is(jsonb_array_length(public.fiados_recebidos(testes.hoje(), testes.hoje())), 2, 'aba de recebidos');
select throws_ok($$ select public.fiados_recebidos(testes.hoje(), testes.hoje() - 1) $$, 'P0001', 'Período inválido.', 'período invertido');

-- ---------------------------------------------------------------------------
-- Mudar o vencimento
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$ select public.mudar_vencimento_fiado(testes.fiado('vB'), testes.hoje() + 10, 'Combinado') $$, '42501', null,
  'caixa não muda o vencimento');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.mudar_vencimento_fiado(testes.fiado('vB'), testes.hoje() - 1, 'Combinado') $$, 'P0001',
  'O novo vencimento não pode ser no passado.', 'data no passado');
select throws_ok($$ select public.mudar_vencimento_fiado(testes.fiado('vB'), testes.hoje() - 5, 'Combinado') $$, 'P0001',
  'O novo vencimento não pode ser no passado.', 'mesma data, no passado');
select throws_ok($$ select public.mudar_vencimento_fiado(testes.fiado('vB'), testes.hoje() + 10, ' ') $$, 'P0001',
  'Conte o motivo da mudança.', 'motivo obrigatório');
select throws_ok($$ select public.mudar_vencimento_fiado(testes.fiado('vA'), testes.hoje() + 10, 'Combinado') $$, 'P0001',
  'Este fiado não está em aberto.', 'fiado recebido não muda');
select lives_ok($$ select public.mudar_vencimento_fiado(testes.fiado('vB'), testes.hoje() + 10, 'Cliente pediu mais prazo') $$,
  'gerente muda o vencimento');
select throws_ok($$ select public.mudar_vencimento_fiado(testes.fiado('vB'), testes.hoje() + 10, 'De novo') $$, 'P0001',
  'Escolha uma data diferente da atual.', 'mesma data');
select is((select vencimento from public.fiados where id = testes.fiado('vB')), testes.hoje() + 10, 'vencimento novo gravado');
select is((select vencimento_antigo from public.fiados_vencimentos where fiado_id = testes.fiado('vB')), testes.hoje() - 5, 'histórico guarda a data antiga');
select is((public.fiados_resumo() ->> 'vencido')::numeric, 0.00, 'nada mais vencido');

-- Sem fiado vencido, a Maria compra fiado de novo sem PIN.
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select lives_ok($$ select testes.vender_fiado('vD', 'maria', 'vB1', 20) $$, 'cliente com vencimento renegociado compra fiado sem PIN');
select is(jsonb_array_length(public.historico_fiados_cliente(testes.v('maria')) -> 'vencimentos'), 1, 'ficha mostra a mudança de vencimento');
select is(jsonb_array_length(public.historico_fiados_cliente(testes.v('maria')) -> 'cobrancas'), 1, 'ficha mostra a cobrança');

-- ---------------------------------------------------------------------------
-- Perdão
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.perdoar_fiado(testes.fiado('vJ'), 'Não vai pagar') $$, '42501', null, 'gerente não dá baixa');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok($$ select public.perdoar_fiado(testes.fiado('vJ'), '') $$, 'P0001', 'Conte o motivo da baixa.', 'motivo obrigatório na baixa');
select is(public.perdoar_fiado(testes.fiado('vJ'), 'Cliente mudou de cidade'), '{"perdoado": 20.00}'::jsonb, 'dono dá baixa');
select is((select estado from public.fiados where id = testes.fiado('vJ')), 'perdoado', 'fiado fica perdoado');
select throws_ok($$ select public.perdoar_fiado(testes.fiado('vJ'), 'De novo') $$, 'P0001', 'Este fiado não está em aberto.', 'não perdoa duas vezes');
select throws_ok($$ select public.receber_fiado(testes.fiado('vJ'), testes.v('dinheiro'), 10) $$, 'P0001', 'Este fiado não está em aberto.',
  'fiado perdoado não recebe');
select is((public.fiados_resumo() ->> 'a_receber')::numeric, 120.00, 'perdoado sai do a receber');
select is((public.dre(testes.hoje()) -> 'atual' ->> 'fiado_perdoado')::numeric, 20.00, 'DRE mostra o fiado perdoado no mês');
select is((public.dre(testes.hoje()) -> 'atual' ->> 'fiado_recebido')::numeric, 120.00, 'perdão não entra como receita');

-- Devolução de venda com fiado perdoado: abate o perdoado e não vira crédito.
select is((public.detalhe_troca(testes.v('vJ')) ->> 'fiado_aberto')::numeric, 20.00, 'troca mostra o perdoado como fiado a abater');
select is((public.registrar_devolucao(jsonb_build_object('id', gen_random_uuid(), 'venda_id', testes.v('vJ'), 'destino', 'credito',
  'itens', jsonb_build_array(jsonb_build_object('item_id', (select id from public.vendas_itens where venda_id = testes.v('vJ')),
    'quantidade', 1, 'estado', 'lacrado')))) ->> 'fiado')::numeric, 20.00, 'devolução abate o fiado perdoado');
select is((select coalesce(sum(valor), 0) from public.creditos_clientes where cliente_id = testes.v('joao')), 0::numeric, 'João não ganha crédito');
select is((select estado from public.fiados where id = testes.fiado('vJ')), 'cancelado', 'fiado perdoado devolvido fica cancelado');
select is((public.dre(testes.hoje()) -> 'atual' ->> 'fiado_perdoado')::numeric, 0.00, 'perdoado devolvido sai da linha do DRE');

-- ---------------------------------------------------------------------------
-- Caixa fechado
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.fechar_caixa((public.resumo_caixa() ->> 'dinheiro')::numeric);
select throws_ok($$ select public.receber_fiados_cliente(testes.v('maria'), testes.v('dinheiro'), 10) $$, 'P0001',
  'Abra o caixa para receber.', 'sem caixa aberto não recebe');

-- ---------------------------------------------------------------------------
-- Isolamento entre lojas e sem login
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is(public.lista_fiados(), '[]'::jsonb, 'outra loja não vê os fiados');
select is((select count(*)::int from public.fiados_vencimentos), 0, 'outra loja não lê vencimentos');
select is((select count(*)::int from public.fiados_cobrancas), 0, 'outra loja não lê cobranças');
select throws_ok($$ select public.perdoar_fiado(testes.fiado('vC'), 'Tentativa') $$, 'P0001', 'Este fiado não está em aberto.',
  'outra loja não dá baixa');
select throws_ok($$ select public.registrar_cobranca_fiado(testes.v('maria')) $$, 'P0001', 'Este cliente não tem fiado em aberto.',
  'outra loja não cobra');
select testes.anonimo();
select throws_ok($$ select public.lista_fiados() $$, '42501', null, 'sem login não lê fiados');
select throws_ok($$ select count(*) from public.fiados_cobrancas $$, '42501', null, 'sem login não lê cobranças');

select * from finish();
rollback;
