-- Testes de RLS e regras do M6 (equipe e comissão). Rodar com: npm test (supabase test db).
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

-- Vendedores dos membros e um vendedor sem login.
insert into testes.ctx select 'vd_caixa', id::text from public.vendedores where usuario_id = testes.v('caixa1');
insert into testes.ctx select 'vd_gerente', id::text from public.vendedores where usuario_id = testes.v('gerente1');

create function testes.vender(p_vendedor uuid, p_variacao uuid, p_qtd int, p_desconto text, p_forma uuid, p_valor text)
returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  perform public.finalizar_venda(jsonb_build_object('id', v_id, 'vendedor_id', p_vendedor, 'desconto_venda', p_desconto,
    'itens', jsonb_build_array(jsonb_build_object('variacao_id', p_variacao, 'quantidade', p_qtd)),
    'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', p_forma, 'valor', p_valor))));
  return v_id;
end $$;
grant execute on function testes.vender(uuid, uuid, int, text, uuid, text) to authenticated;

select is((select count(*)::int from public.vendedores where tenant_id = testes.v('t1')), 3, 'cada membro da equipe vira vendedor');
select is((select comissao_padrao from public.lojas where id = testes.v('l1')), 3.00, 'percentual padrão começa em 3%');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.salvar_vendedor('{"nome": "Ana"}'::jsonb) $$, '42501', NULL, 'gerente não cadastra vendedor');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok($$ insert into testes.ctx values ('ana', public.salvar_vendedor('{"nome": "Ana Vendedora", "percentual": "5"}'::jsonb)::text) $$,
  'dono cadastra vendedora sem login');
select throws_ok($$ select public.salvar_vendedor('{"nome": "X", "percentual": "5"}'::jsonb) $$, 'P0001', 'Informe o nome do vendedor.', 'nome curto é recusado');
select throws_ok($$ select public.salvar_vendedor('{"nome": "Bia", "percentual": "150"}'::jsonb) $$, 'P0001', 'O percentual vai de 0 a 100.', 'percentual acima de 100 é recusado');

-- ---------------------------------------------------------------------------
-- Vendas e comissão
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
-- Venda 1: caixa, 289,90 com 28,99 de desconto = 260,91 a 3% = 7,83.
insert into testes.ctx values ('v1', testes.vender(null, testes.v('vA'), 1, '28.99', testes.v('pix'), '260.91')::text);
select is((select vendedor_id from public.vendas where id = testes.v('v1')), testes.v('vd_caixa'), 'sem escolha, o vendedor é quem está no caixa');
select is((select comissao_percentual from public.vendas where id = testes.v('v1')), 3.00, 'venda grava o percentual do momento');
-- Venda 2: Ana, 10 sabonetes = 199,00 a 5% = 9,95.
insert into testes.ctx values ('v2', testes.vender(testes.v('ana'), testes.v('vC'), 10, '', testes.v('dinheiro'), '199')::text);
-- Venda 3: caixa, cancelada depois.
insert into testes.ctx values ('v3', testes.vender(null, testes.v('vC'), 1, '', testes.v('dinheiro'), '19.90')::text);

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.salvar_vendedor(jsonb_build_object('id', testes.v('ana'), 'nome', 'Ana Vendedora', 'percentual', '10'));
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.cancelar_venda(testes.v('v3'), 'Cliente desistiu');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((select comissao from public.resumo_comissoes((now() at time zone 'America/Sao_Paulo')::date) where vendedor_id = testes.v('ana')), 9.95,
  'mudar o percentual não altera venda já feita');
select is((select (vendas, bruto, descontos, base, comissao)::text from public.resumo_comissoes((now() at time zone 'America/Sao_Paulo')::date) where vendedor_id = testes.v('vd_caixa')),
  '(1,289.90,28.99,260.91,7.83)', 'comissão sobre o total com desconto; venda cancelada fica fora');
select is((select percentual from public.resumo_comissoes((now() at time zone 'America/Sao_Paulo')::date) where vendedor_id = testes.v('ana')), 10.00,
  'resumo mostra o percentual atual');

-- O caixa vê só a própria linha e as próprias vendas.
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select count(*)::int from public.resumo_comissoes((now() at time zone 'America/Sao_Paulo')::date)), 1, 'caixa vê só a própria comissão');
select is((select count(*)::int from public.vendas_do_vendedor(testes.v('vd_caixa'), (now() at time zone 'America/Sao_Paulo')::date)), 2,
  'caixa lista as próprias vendas do mês, inclusive a cancelada');
select throws_ok($$ select * from public.vendas_do_vendedor(testes.v('ana'), (now() at time zone 'America/Sao_Paulo')::date) $$, '42501', NULL,
  'caixa não vê vendas de outro vendedor');
select throws_ok($$ select public.trocar_vendedor(testes.v('v1'), testes.v('ana'), 'Atendeu') $$, '42501', NULL, 'caixa não troca vendedor');
select throws_ok($$ update public.vendas set vendedor_id = testes.v('ana') $$, '42501', NULL, 'ninguém troca vendedor direto na tabela');

-- ---------------------------------------------------------------------------
-- Troca de vendedor
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.trocar_vendedor(testes.v('v1'), testes.v('ana'), '') $$, 'P0001', 'Informe o motivo da troca.', 'troca exige motivo');
select lives_ok($$ select public.trocar_vendedor(testes.v('v1'), testes.v('ana'), 'Quem atendeu foi a Ana') $$, 'gerente troca o vendedor');
select is((select count(*)::int from public.vendas_vendedor_historico where venda_id = testes.v('v1')), 1, 'troca grava histórico');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
-- Ana: 9,95 + 260,91 a 10% (26,09) = 36,04.
select is((select (vendas, comissao)::text from public.resumo_comissoes((now() at time zone 'America/Sao_Paulo')::date) where vendedor_id = testes.v('ana')),
  '(2,36.04)', 'a comissão vai para o novo vendedor, pelo percentual dele');

-- ---------------------------------------------------------------------------
-- Fechamento e pagamento
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.fechar_comissoes((now() at time zone 'America/Sao_Paulo')::date) $$, '42501', NULL, 'gerente não fecha o mês');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok($$ select public.fechar_comissoes(((now() at time zone 'America/Sao_Paulo')::date + interval '2 months')::date) $$, 'P0001',
  'Não dá para fechar um mês que ainda não começou.', 'mês futuro não fecha');
select throws_ok($$ select public.pagar_comissao((now() at time zone 'America/Sao_Paulo')::date, testes.v('ana'), testes.v('pix'), (now() at time zone 'America/Sao_Paulo')::date) $$,
  'P0001', 'Feche o mês antes de registrar o pagamento.', 'pagamento só com o mês fechado');
select lives_ok($$ select public.fechar_comissoes((now() at time zone 'America/Sao_Paulo')::date) $$, 'dono fecha o mês');
select throws_ok($$ select public.fechar_comissoes((now() at time zone 'America/Sao_Paulo')::date) $$, 'P0001', 'Este mês já foi fechado.', 'mês não fecha duas vezes');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select lives_ok($$ select testes.vender(null, testes.v('vC'), 1, '', testes.v('dinheiro'), '19.90') $$, 'venda depois do fechamento');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((select (vendas, comissao, fechado)::text from public.resumo_comissoes((now() at time zone 'America/Sao_Paulo')::date) where vendedor_id = testes.v('vd_caixa')),
  '(0,0,t)', 'mês fechado mostra os números congelados');
select throws_ok($$ select public.trocar_vendedor(testes.v('v2'), testes.v('vd_caixa'), 'Teste') $$, 'P0001', 'As comissões deste mês já foram fechadas.',
  'mês fechado não troca vendedor');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.pagar_comissao((now() at time zone 'America/Sao_Paulo')::date, testes.v('ana'), testes.v('pix'), (now() at time zone 'America/Sao_Paulo')::date) $$,
  '42501', NULL, 'gerente não registra pagamento');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select lives_ok($$ select public.pagar_comissao((now() at time zone 'America/Sao_Paulo')::date, testes.v('ana'), testes.v('pix'), (now() at time zone 'America/Sao_Paulo')::date) $$,
  'dono registra o pagamento');
select is((select pago_em from public.resumo_comissoes((now() at time zone 'America/Sao_Paulo')::date) where vendedor_id = testes.v('ana')),
  (now() at time zone 'America/Sao_Paulo')::date, 'pagamento fica com a data, para o DRE');
select throws_ok($$ select public.pagar_comissao((now() at time zone 'America/Sao_Paulo')::date, testes.v('ana'), testes.v('pix'), (now() at time zone 'America/Sao_Paulo')::date) $$,
  'P0001', 'Nada a pagar para este vendedor no mês, ou já foi pago.', 'não paga duas vezes');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select count(*)::int from public.comissoes_vendedores), 0, 'caixa sem comissão no mês não vê linha de outro');

-- ---------------------------------------------------------------------------
-- Membro novo, isolamento e anon
-- ---------------------------------------------------------------------------
select testes.sair();
insert into auth.users (id, email, aud, role) values ('00000000-0000-0000-0000-0000000000a4', 'caixa2@loja1.com', 'authenticated', 'authenticated');
insert into public.usuarios_loja (tenant_id, loja_id, usuario_id, email, nome, papel)
values (testes.v('t1'), testes.v('l1'), '00000000-0000-0000-0000-0000000000a4', 'caixa2@loja1.com', 'Caixa Dois', 'caixa');
select is((select nome from public.vendedores where usuario_id = '00000000-0000-0000-0000-0000000000a4'), 'Caixa Dois', 'membro novo vira vendedor');
update public.usuarios_loja set estado = 'removido' where usuario_id = '00000000-0000-0000-0000-0000000000a4';
select is((select ativo from public.vendedores where usuario_id = '00000000-0000-0000-0000-0000000000a4'), false, 'membro removido deixa de vender');

select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select count(*)::int from public.vendedores), 1, 'outro tenant só vê o próprio vendedor');
select is((select count(*)::int from public.resumo_comissoes((now() at time zone 'America/Sao_Paulo')::date)), 1, 'resumo do outro tenant só traz o dele');
select public.abrir_caixa(0);
select throws_ok($$ select public.finalizar_venda(jsonb_build_object('id', gen_random_uuid(), 'vendedor_id', testes.v('ana'),
  'itens', '[]'::jsonb, 'pagamentos', '[]'::jsonb)) $$, 'P0001', 'Escolha o vendedor.', 'não vende com vendedor de outra loja');

select testes.sair();
set local role anon;
select throws_ok($$ select * from public.resumo_comissoes(current_date) $$, '42501', NULL, 'anon não vê comissões');
reset role;

select * from finish();
rollback;
