-- Testes do M13 (app do gestor). Rodar com: npm test (supabase test db).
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



-- ---------------------------------------------------------------------------
-- Vendas e caixa (o caixa registra; dono e gerente recebem)
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
insert into testes.ctx values ('v1', gen_random_uuid()::text), ('v2', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('v1'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '150'))));
select public.finalizar_venda(jsonb_build_object('id', testes.v('v2'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));

-- ---------------------------------------------------------------------------
-- O caixa não entra no app
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.gestor_hoje() $$, '42501', 'O app do gestor é de dono e gerente.', 'caixa não vê o Hoje');
select throws_ok($$ select public.gestor_vendas() $$, '42501', null, 'caixa não vê as vendas do app');
select throws_ok($$ select public.gestor_venda(testes.v('v1')) $$, '42501', null, 'caixa não vê o detalhe pelo app');
select throws_ok($$ select public.gestor_resumo() $$, '42501', null, 'caixa não vê o resumo');
select throws_ok($$ select public.inscrever_gestor('{"endpoint": "https://push.exemplo/c", "p256dh": "x", "auth": "y"}') $$,
  '42501', null, 'caixa não inscreve aparelho');
select throws_ok($$ select public.salvar_preferencias_gestor('{"venda": false}') $$, '42501', null, 'caixa não salva preferências');
select throws_ok($$ select public.dados_aviso_gestor('venda', testes.v('v1')) $$, '42501', null, 'caixa não lê dados de aviso');

-- ---------------------------------------------------------------------------
-- Telas
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is((public.gestor_hoje() #>> '{hoje,vendas}')::int, 2, 'Hoje conta as vendas do dia');
select is((public.gestor_hoje() #>> '{hoje,total}')::numeric, 120.00, 'Hoje soma o total do dia');
select is((public.gestor_hoje() #>> '{formas,0,valor}')::numeric, 120.00, 'dinheiro entra sem o troco');
select is(jsonb_array_length(public.gestor_hoje() -> 'ultimas'), 2, 'últimas vendas do dia');
select ok(public.gestor_hoje() -> 'caixa' is not null, 'mostra o caixa aberto');
select is(jsonb_array_length(public.gestor_vendas() -> 'vendas'), 2, 'lista as vendas de hoje');
select is(jsonb_array_length(public.gestor_vendas(current_date - 30) -> 'vendas'), 0, 'outro dia sem vendas');
select is((public.gestor_venda(testes.v('v1')) ->> 'total')::numeric, 100.00, 'detalhe da venda');
select is(jsonb_array_length(public.gestor_venda(testes.v('v1')) -> 'itens'), 1, 'detalhe traz os itens');
select ok(public.gestor_resumo() ? 'fechamentos', 'resumo responde');

-- ---------------------------------------------------------------------------
-- Inscrições e preferências
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.inscrever_gestor('{"endpoint": "http://inseguro", "p256dh": "x", "auth": "y"}') $$,
  'P0001', 'Inscrição inválida.', 'endpoint sem https é recusado');
select public.inscrever_gestor('{"endpoint": "https://push.exemplo/g", "p256dh": "pg", "auth": "ag", "aparelho": "Android"}');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.inscrever_gestor('{"endpoint": "https://push.exemplo/d", "p256dh": "pd", "auth": "ad", "aparelho": "iPhone"}');
select is((select count(*)::int from public.gestor_inscricoes), 1, 'o dono vê só a própria inscrição');
select is((public.preferencias_gestor() ->> 'venda')::boolean, true, 'venda começa ligada');
select is((public.preferencias_gestor() ->> 'desconto')::boolean, false, 'desconto começa desligado');
select is((public.preferencias_gestor() ->> 'resumo_dia')::boolean, false, 'resumo do dia começa desligado');
select is(jsonb_array_length(public.inscricoes_teste_gestor()), 1, 'aviso de teste vai só para os aparelhos da pessoa');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is((select count(*)::int from public.gestor_inscricoes), 1, 'o gerente vê só a própria inscrição');
select is((select count(*)::int from public.gestor_preferencias), 0, 'sem preferências salvas ainda');

-- ---------------------------------------------------------------------------
-- Quem recebe (só o servidor)
-- ---------------------------------------------------------------------------
select testes.sair();
grant usage on schema testes to service_role;
grant select on testes.ctx to service_role;
grant execute on all functions in schema testes to service_role;
set local role service_role;
select is(jsonb_array_length(public.dados_aviso_gestor('venda', testes.v('v1')) -> 'destinatarios'), 2, 'dono e gerente recebem a venda');
select is((public.dados_aviso_gestor('venda', testes.v('v1')) ->> 'numero')::int > 0, true, 'aviso traz o número da venda');
select is(public.dados_aviso_gestor('venda', testes.v('v1')) ->> 'loja', 'Perfumaria Um', 'aviso traz o nome da loja');
select is(jsonb_array_length(public.dados_aviso_gestor('desconto', testes.v('v1')) -> 'destinatarios'), null::int, 'sem desconto liberado, não há aviso');
select is(public.dados_aviso_gestor('cancelamento', testes.v('v1')), null, 'venda concluída não gera aviso de cancelamento');
select is(jsonb_array_length(public.dados_aviso_gestor('resumo', testes.v('l1')) -> 'destinatarios'), 0, 'resumo do dia começa desligado para todos');
select is((select count(*)::int from public.lojas_resumo_gestor()), 0, 'nenhuma loja quer o resumo ainda');
reset role;

-- Preferência desligada tira o destinatário.
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.salvar_preferencias_gestor('{"venda": false, "resumo_dia": true, "esconder_valores": true, "outra": true, "fechamento": "sim"}');
select is(public.preferencias_gestor(), '{"venda": false, "cancelamento": true, "fechamento": true, "desconto": false, "resumo_dia": true, "esconder_valores": true}'::jsonb,
  'salva só as chaves conhecidas e booleanas');
select testes.sair();
set local role service_role;
select is(jsonb_array_length(public.dados_aviso_gestor('venda', testes.v('v1')) -> 'destinatarios'), 1, 'venda desligada tira o gerente');
select is(public.dados_aviso_gestor('venda', testes.v('v1')) #>> '{destinatarios,0,usuario_id}', testes.t('dono1'), 'fica só o dono');
select is(jsonb_array_length(public.dados_aviso_gestor('resumo', testes.v('l1')) -> 'destinatarios'), 1, 'o gerente pediu o resumo');
select is((public.dados_aviso_gestor('resumo', testes.v('l1')) #>> '{destinatarios,0,esconder_valores}')::boolean, true, 'com valores escondidos');
select is((select count(*)::int from public.lojas_resumo_gestor()), 1, 'a loja entra no resumo das 20 h');
reset role;

-- Quem fez a ação não recebe o próprio aviso: o dono cancela, só o gerente seria avisado.
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.cancelar_venda(testes.v('v2'), 'Teste');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.fechar_caixa(220);
select testes.sair();
insert into testes.ctx select 'cx', id::text from public.caixas where loja_id = testes.v('l1') and estado = 'fechado';
set local role service_role;
select is(jsonb_array_length(public.dados_aviso_gestor('cancelamento', testes.v('v2')) -> 'destinatarios'), 1, 'cancelamento avisa o outro gestor');
select is(public.dados_aviso_gestor('cancelamento', testes.v('v2')) #>> '{destinatarios,0,usuario_id}', testes.t('gerente1'), 'o autor fica de fora');
select is(public.dados_aviso_gestor('cancelamento', testes.v('v2')) ->> 'quem', 'dono1', 'aviso diz quem cancelou');
select is(jsonb_array_length(public.dados_aviso_gestor('fechamento', testes.v('cx')) -> 'destinatarios'), 2, 'fechamento avisa dono e gerente');
select is((public.dados_aviso_gestor('fechamento', testes.v('cx')) ->> 'total')::numeric, 100.00, 'fechamento traz o total vendido no caixa');
select is(public.dados_aviso_gestor('outro', testes.v('v1')), null, 'tipo desconhecido não gera aviso');
reset role;

-- Removido da loja some dos destinatários na mesma hora.
update public.usuarios_loja set estado = 'removido' where usuario_id = testes.v('gerente1');
set local role service_role;
select is(jsonb_array_length(public.dados_aviso_gestor('fechamento', testes.v('cx')) -> 'destinatarios'), 1, 'gerente removido não recebe');
reset role;
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.gestor_hoje() $$, null, null, 'gerente removido não entra no app');
select testes.sair();
update public.usuarios_loja set estado = 'ativo' where usuario_id = testes.v('gerente1');

-- Registro dos avisos e limpeza de aparelho recusado.
set local role service_role;
select public.registrar_avisos_gestor(jsonb_build_array(jsonb_build_object(
  'usuario_id', testes.v('dono1'), 'tenant_id', testes.v('t1'), 'loja_id', testes.v('l1'), 'tipo', 'venda',
  'ref', testes.v('v1'), 'texto', 'Venda nº 1 · R$ 100,00', 'endpoints', jsonb_build_array('https://push.exemplo/d'))));
select public.apagar_inscricao_gestor('https://push.exemplo/g');
reset role;
select ok((select ultimo_envio_em is not null from public.gestor_inscricoes where endpoint = 'https://push.exemplo/d'), 'marca o último envio');
select is((select count(*)::int from public.gestor_inscricoes where endpoint = 'https://push.exemplo/g'), 0, 'aparelho recusado é apagado');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((select count(*)::int from public.gestor_avisos), 1, 'o dono vê o próprio histórico');
select public.remover_inscricao_gestor('https://push.exemplo/d');
select is((select count(*)::int from public.gestor_inscricoes), 0, 'o dono remove o próprio aparelho');
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select is((select count(*)::int from public.gestor_avisos), 0, 'o gerente não vê o histórico do dono');
select throws_ok($$ insert into public.gestor_avisos (tenant_id, loja_id, usuario_id, tipo, texto)
  values (testes.v('t1'), testes.v('l1'), testes.v('gerente1'), 'teste', 'x') $$, '42501', null, 'ninguém grava aviso direto');
select throws_ok($$ select public.registrar_avisos_gestor('[]') $$, '42501', null, 'registrar avisos é só do servidor');
select throws_ok($$ select public.apagar_inscricao_gestor('x') $$, '42501', null, 'apagar inscrição alheia é só do servidor');
select throws_ok($$ select public.lojas_resumo_gestor() $$, '42501', null, 'lista do resumo é só do servidor');

-- ---------------------------------------------------------------------------
-- Outro tenant e anônimo
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is(public.gestor_venda(testes.v('v1')), null, 'outro tenant não vê a venda');
select is((public.gestor_hoje() #>> '{hoje,vendas}')::int, 0, 'outro tenant tem o próprio dia');
select is((select count(*)::int from public.gestor_avisos), 0, 'outro tenant não vê avisos');
select is((select count(*)::int from public.gestor_preferencias), 0, 'outro tenant não vê preferências');

select testes.anonimo();
select throws_ok($$ select public.gestor_hoje() $$, '42501', null, 'anônimo não vê o Hoje');
select throws_ok($$ select public.inscrever_gestor('{}') $$, '42501', null, 'anônimo não inscreve');
select throws_ok($$ select count(*) from public.gestor_inscricoes $$, '42501', null, 'anônimo não lê inscrições');
select testes.sair();

-- ---------------------------------------------------------------------------
-- Marca da loja (cores do app)
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.salvar_marca_loja('#0b3d24', '#d4af37') $$, '42501', null, 'o gerente não muda as cores');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok($$ select public.salvar_marca_loja('verde', '#d4af37') $$, 'P0001', 'Use uma cor no formato #RRGGBB.', 'cor inválida é recusada');
select public.salvar_marca_loja('#0B3D24', '#d4af37');
select is((select cor_marca || ' ' || cor_destaque from public.lojas), '#0b3d24 #d4af37', 'o dono salva as cores, em minúsculas');
select throws_ok($$ select public.marca_loja(testes.v('l1')) $$, '42501', null, 'a marca para o manifesto é só do servidor');
select testes.sair();
set local role service_role;
select is(public.marca_loja(testes.v('l1')) ->> 'cor_marca', '#0b3d24', 'o servidor lê a marca da loja');
reset role;
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select cor_marca from public.lojas), null, 'a outra loja continua sem cor');
select public.salvar_marca_loja('', '');
select testes.sair();

select * from finish();
rollback;
