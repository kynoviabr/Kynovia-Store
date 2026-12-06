-- Testes do M19 fase A (conexão com a Aura). Rodar com: npm test (supabase test db).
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
-- O banco local pode ter eventos de testes manuais: conta só os deste teste.
insert into testes.ctx select 'eventos_antes', count(*)::text from public.aura_eventos;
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
-- Consentimento de WhatsApp
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
insert into testes.ctx values ('maria', public.salvar_cliente(
  '{"nome": "Maria Silva", "telefone": "11999990000", "aceita_whatsapp": true}'::jsonb)::text);
insert into testes.ctx values ('joao', public.salvar_cliente('{"nome": "João Lima", "telefone": "11988880000"}'::jsonb)::text);
insert into testes.ctx values ('ana', public.salvar_cliente('{"nome": "Ana Sem Telefone", "aceita_whatsapp": true}'::jsonb)::text);
select testes.sair();

select is((select aceita_whatsapp from public.clientes where id = testes.v('maria')), true, 'cliente com telefone aceita WhatsApp');
select ok((select aceita_whatsapp_em is not null from public.clientes where id = testes.v('maria')), 'a data do aceite fica gravada');
select is((select aceita_whatsapp from public.clientes where id = testes.v('joao')), false, 'sem marcar, não aceita');
select is((select aceita_whatsapp from public.clientes where id = testes.v('ana')), false, 'sem telefone, não há consentimento');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
-- Salvar sem a chave aceita_whatsapp não mexe no consentimento.
select public.salvar_cliente(jsonb_build_object('id', testes.v('maria'), 'nome', 'Maria Silva Souza', 'telefone', '11999990000'));
select is((select aceita_whatsapp from public.clientes where id = testes.v('maria')), true, 'editar sem a chave mantém o consentimento');
select public.definir_whatsapp_cliente(testes.v('joao'), true);
select is((select c.aceita_whatsapp from public.buscar_clientes('João') c), true, 'aceite no PDV aparece na busca');
select public.definir_whatsapp_cliente(testes.v('joao'), false);
select testes.sair();
select ok((select not aceita_whatsapp and whatsapp_recusado_em is not null and aceita_whatsapp_em is null from public.clientes where id = testes.v('joao')),
  'desmarcar grava a recusa com data');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.definir_whatsapp_cliente(testes.v('joao'), true);

-- ---------------------------------------------------------------------------
-- Vendas
-- ---------------------------------------------------------------------------
insert into testes.ctx values ('v1', gen_random_uuid()::text), ('v2', gen_random_uuid()::text), ('v3', gen_random_uuid()::text),
  ('vc', gen_random_uuid()::text), ('va', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('v1'), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vA1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '100'))));
select public.finalizar_venda(jsonb_build_object('id', testes.v('v2'), 'cliente_id', testes.v('ana'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
select public.finalizar_venda(jsonb_build_object('id', testes.v('v3'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
select public.finalizar_venda(jsonb_build_object('id', testes.v('vc'), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
select public.finalizar_venda(jsonb_build_object('id', testes.v('va'), 'cliente_id', testes.v('joao'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.cancelar_venda(testes.v('vc'), 'Teste de cancelamento');

-- ---------------------------------------------------------------------------
-- Canal da loja
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(public.preparar_whatsapp(testes.v('v1')) ->> 'situacao', 'nao_conectado', 'sem número conectado, nada sai');
select throws_ok($$ select public.salvar_canal_whatsapp('conectado', '+55 11 3333-4444') $$, '42501', 'Só dono e gerente veem o WhatsApp da loja.',
  'o caixa não mexe no canal');
select throws_ok($$ select public.definir_recibo_automatico(true) $$, '42501', null, 'o caixa não liga o recibo automático');
select is((select count(*)::int from public.whatsapp_lojas), 0, 'o caixa não lê o canal');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select throws_ok($$ select public.salvar_canal_whatsapp('conectando') $$, 'P0001', 'Só o dono conecta o WhatsApp da loja.', 'o gerente não conecta');
select throws_ok($$ select public.definir_recibo_automatico(true) $$, 'P0001', 'Conecte o WhatsApp da loja antes.', 'sem número, não liga o automático');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.salvar_canal_whatsapp('conectando');
select is((select situacao from public.whatsapp_lojas), 'conectando', 'o dono começa a conexão');
select throws_ok($$ select public.salvar_canal_whatsapp('ligado') $$, 'P0001', 'Situação inválida.', 'situação inválida é recusada');
select public.salvar_canal_whatsapp('conectado', '+55 11 3333-4444');
select ok((select situacao = 'conectado' and numero = '+55 11 3333-4444' and conectado_em is not null and conectado_por = testes.v('dono1')
  from public.whatsapp_lojas), 'conectado com número, data e quem');
select is((select recibo_automatico from public.whatsapp_lojas), false, 'o recibo automático começa desligado');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(public.preparar_whatsapp(testes.v('v1')) ->> 'situacao', 'desligado', 'com o automático desligado, nada sai');

select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.salvar_canal_whatsapp('conectado');
select is((select numero from public.whatsapp_lojas), '+55 11 3333-4444', 'sincronizar sem número mantém o número');
select public.definir_recibo_automatico(true);
select is((select count(*)::int from public.whatsapp_lojas where recibo_automatico), 1, 'o gerente liga o recibo automático');

-- ---------------------------------------------------------------------------
-- Recibo automático
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(public.preparar_whatsapp(testes.v('v2')) ->> 'situacao', 'sem_telefone', 'cliente sem telefone: nada sai');
select is(public.preparar_whatsapp(testes.v('v3')) ->> 'situacao', 'sem_telefone', 'venda sem cliente: nada sai');
select throws_ok($$ select public.preparar_whatsapp(testes.v('vc')) $$, 'P0001', 'Venda cancelada não gera recibo.', 'venda cancelada não gera recibo');

insert into testes.ctx select 'p1', public.preparar_whatsapp(testes.v('v1'))::text;
select is((testes.t('p1')::jsonb ->> 'enviar')::boolean, true, 'cliente que aceitou: pode sair');
select is(testes.t('p1')::jsonb ->> 'telefone', '11999990000', 'com o telefone do cliente');
select is(testes.t('p1')::jsonb #>> '{cliente,nome}', 'Maria Silva Souza', 'e o nome do cliente');
select is(testes.t('p1')::jsonb ->> 'loja', 'Perfumaria Um', 'e o nome da loja');
select is(public.preparar_whatsapp(testes.v('v1')) ->> 'situacao', 'ja_enviado', 'pedido em andamento não sai de novo');
select public.concluir_whatsapp((testes.t('p1')::jsonb ->> 'id')::bigint, '', 'A Aura não respondeu.');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select ok((select situacao = 'falhou' and erro = 'A Aura não respondeu.' and origem = 'aura' and cliente_id = testes.v('maria')
  from public.envios_whatsapp where venda_id = testes.v('v1')), 'falha fica registrada com o motivo');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
insert into testes.ctx select 'p2', public.preparar_whatsapp(testes.v('v1'))::text;
select is(testes.t('p2')::jsonb ->> 'id', testes.t('p1')::jsonb ->> 'id', 'depois da falha, tenta de novo no mesmo registro');
-- Outra pessoa não conclui o pedido de quem pediu.
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select public.concluir_whatsapp((testes.t('p2')::jsonb ->> 'id')::bigint, 'msg-outro');
select is((select situacao from public.envios_whatsapp where venda_id = testes.v('v1')), 'pedido', 'só quem pediu conclui');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.concluir_whatsapp((testes.t('p2')::jsonb ->> 'id')::bigint, 'msg-1');
select is(public.preparar_whatsapp(testes.v('v1')) ->> 'situacao', 'ja_enviado', 'enviado não sai de novo');
select is((select count(*)::int from public.envios_whatsapp), 0, 'o caixa não lê o histórico de envios');

insert into testes.ctx select 'pa', public.preparar_whatsapp(testes.v('va'))::text;
select public.concluir_whatsapp((testes.t('pa')::jsonb ->> 'id')::bigint, 'msg-2');

select testes.entrar(testes.v('dono1'), testes.v('t1'));
select ok((select situacao = 'enviado' and aura_mensagem_id = 'msg-1' and erro is null from public.envios_whatsapp where venda_id = testes.v('v1')),
  'enviado com o id da mensagem da Aura');
-- O botão manual continua registrando como antes.
select public.registrar_whatsapp('venda', testes.v('v1'));
select is((select count(*)::int from public.envios_whatsapp where venda_id = testes.v('v1') and origem = 'manual' and situacao is null), 1,
  'envio manual continua sem situação');
select throws_ok($$ insert into public.envios_whatsapp (tenant_id, loja_id, tipo, venda_id) values (testes.v('t1'), testes.v('l1'), 'venda', testes.v('v1')) $$,
  '42501', null, 'ninguém grava direto na tabela');

-- ---------------------------------------------------------------------------
-- Avisos da Aura
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.webhook_aura('{}'::jsonb) $$, '42501', null, 'usuário logado não chama o webhook');
select testes.sair();
grant usage on schema testes to service_role;
grant select on testes.ctx to service_role;
grant execute on all functions in schema testes to service_role;
set local role service_role;
select is(public.webhook_aura(jsonb_build_object('id', 'evt-1', 'type', 'message.status', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('id', 'w', 'external_id', testes.v('l1')), 'message', jsonb_build_object('id', 'msg-1', 'status', 'read')))) ->> 'ok',
  'true', 'aviso de leitura é aceito');
select is(public.webhook_aura(jsonb_build_object('id', 'evt-1', 'type', 'message.status', 'data', '{}'::jsonb)) ->> 'repetido',
  'true', 'aviso repetido é ignorado');
select public.webhook_aura(jsonb_build_object('id', 'evt-2', 'type', 'message.status', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('external_id', testes.v('l1')), 'message', jsonb_build_object('id', 'msg-1', 'status', 'delivered'))));
-- Aviso de outra loja com o mesmo id de mensagem não mexe nesta.
select public.webhook_aura(jsonb_build_object('id', 'evt-3', 'type', 'message.status', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('external_id', gen_random_uuid()), 'message', jsonb_build_object('id', 'msg-2', 'status', 'failed'))));
select public.webhook_aura(jsonb_build_object('id', 'evt-4', 'type', 'message.status', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('external_id', 'nao-e-uuid'), 'message', jsonb_build_object('id', 'msg-2', 'status', 'failed'))));
select public.webhook_aura(jsonb_build_object('id', 'evt-5', 'type', 'message.status', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('external_id', testes.v('l1')), 'message', jsonb_build_object('id', 'msg-2', 'status', 'failed'))));

-- Contato novo: liga ao cliente quando o telefone existe na loja.
select is(public.webhook_aura(jsonb_build_object('id', 'evt-6', 'type', 'contact.created', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('external_id', testes.v('l1')), 'contact', jsonb_build_object('id', 'ct-1', 'phone', '5511999990000')))) #>> '{ligar,cliente}',
  testes.t('maria'), 'contato novo com telefone conhecido é ligado ao cliente');
select is(public.webhook_aura(jsonb_build_object('id', 'evt-7', 'type', 'contact.created', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('external_id', testes.v('l1')), 'contact', jsonb_build_object('id', 'ct-2', 'phone', '5511900000000')))) -> 'ligar',
  null, 'telefone desconhecido não cria cliente');
select is((select count(*)::int from public.clientes where telefone = '11900000000'), 0, 'nenhum cliente criado');

-- Pedido para sair.
select public.webhook_aura(jsonb_build_object('id', 'evt-8', 'type', 'message.received', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('external_id', testes.v('l1')), 'contact', jsonb_build_object('phone', '5511999990000'),
  'message', jsonb_build_object('body', 'Obrigada!'))));
select public.webhook_aura(jsonb_build_object('id', 'evt-9', 'type', 'message.received', 'data', jsonb_build_object(
  'workspace', jsonb_build_object('external_id', testes.v('l1')), 'contact', jsonb_build_object('phone', '+55 (11) 98888-0000'),
  'message', jsonb_build_object('body', '  sair '))));
reset role;
select is((select situacao from public.envios_whatsapp where aura_mensagem_id = 'msg-1'), 'lido', 'evento atrasado não rebaixa a situação');
select ok((select situacao = 'falhou' and erro is not null from public.envios_whatsapp where aura_mensagem_id = 'msg-2'), 'falha da entrega fica registrada');
select is((select aceita_whatsapp from public.clientes where id = testes.v('maria')), true, 'mensagem comum não mexe no consentimento');
select ok((select not aceita_whatsapp and whatsapp_recusado_em is not null from public.clientes where id = testes.v('joao')),
  '"sair" desmarca o consentimento com data');
select is((select count(*)::int from public.aura_eventos) - testes.t('eventos_antes')::int, 9, 'os avisos processados ficam guardados');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
insert into testes.ctx values ('vb', gen_random_uuid()::text);
select public.finalizar_venda(jsonb_build_object('id', testes.v('vb'), 'cliente_id', testes.v('joao'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
select is(public.preparar_whatsapp(testes.v('vb')) ->> 'situacao', 'sem_consentimento', 'depois do "sair", o próximo recibo não sai');
select throws_ok($$ select count(*) from public.aura_eventos $$, '42501', null, 'usuário não lê os avisos da Aura');

-- ---------------------------------------------------------------------------
-- Outro tenant e sem login
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select count(*)::int from public.whatsapp_lojas), 0, 'outro tenant não vê o canal');
select is((select count(*)::int from public.envios_whatsapp), 0, 'outro tenant não vê os envios');
select throws_ok($$ select public.preparar_whatsapp(testes.v('v1')) $$, 'P0001', 'Venda não encontrada.', 'outro tenant não envia recibo da venda');
select throws_ok($$ select public.definir_whatsapp_cliente(testes.v('maria'), false) $$, 'P0001', 'Cliente não encontrado.',
  'outro tenant não mexe no consentimento');

select testes.anonimo();
select throws_ok($$ select count(*) from public.whatsapp_lojas $$, '42501', null, 'sem login não lê o canal');
select throws_ok($$ select public.preparar_whatsapp(testes.v('v1')) $$, '42501', null, 'sem login não envia');
select throws_ok($$ select public.salvar_canal_whatsapp('conectado') $$, '42501', null, 'sem login não mexe no canal');
select throws_ok($$ select public.definir_whatsapp_cliente(testes.v('maria'), false) $$, '42501', null, 'sem login não mexe no consentimento');
select throws_ok($$ select public.webhook_aura('{}'::jsonb) $$, '42501', null, 'sem login não chama o webhook');

select * from finish();
rollback;
