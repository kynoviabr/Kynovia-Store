-- Testes do M5 (recibos). Rodar com: npm test (supabase test db).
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
-- Vendas: com cliente que aceita e-mail, sem consentimento e sem cliente
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.abrir_caixa(100);
insert into testes.ctx values ('maria', public.salvar_cliente(
  '{"nome": "Maria Silva Souza", "telefone": "11999990000", "email": "Maria@Exemplo.com", "cpf": "52998224725", "aceita_email": true}'::jsonb)::text);
insert into testes.ctx values ('joao', public.salvar_cliente(
  '{"nome": "João Lima", "telefone": "11988880000", "email": "joao@exemplo.com"}'::jsonb)::text);
insert into testes.ctx values ('v1', gen_random_uuid()::text), ('v2', gen_random_uuid()::text), ('v3', gen_random_uuid()::text),
  ('vc', gen_random_uuid()::text);
-- v1: Maria, com consentimento, 1 perfume e 1 sabonete de presente.
select public.finalizar_venda(jsonb_build_object('id', testes.v('v1'), 'cliente_id', testes.v('maria'), 'aceita_email', true,
  'itens', jsonb_build_array(
    jsonb_build_object('variacao_id', testes.v('vA1'), 'quantidade', 1),
    jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1, 'presente', true)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '150'))));
-- v2: João, sem consentimento.
select public.finalizar_venda(jsonb_build_object('id', testes.v('v2'), 'cliente_id', testes.v('joao'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
-- v3: sem cliente.
select public.finalizar_venda(jsonb_build_object('id', testes.v('v3'),
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
-- vc: Maria, depois cancelada.
select public.finalizar_venda(jsonb_build_object('id', testes.v('vc'), 'cliente_id', testes.v('maria'), 'aceita_email', true,
  'itens', jsonb_build_array(jsonb_build_object('variacao_id', testes.v('vB1'), 'quantidade', 1)),
  'pagamentos', jsonb_build_array(jsonb_build_object('forma_id', testes.v('dinheiro'), 'valor', '20'))));
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select public.cancelar_venda(testes.v('vc'), 'Teste de cancelamento');

-- ---------------------------------------------------------------------------
-- Link do recibo
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
insert into testes.ctx values ('cod1', public.link_recibo('venda', testes.v('v1')));
select matches(testes.t('cod1'), '^[0-9a-f]{32}$', 'o código tem 32 caracteres aleatórios');
select is(public.link_recibo('venda', testes.v('v1')), testes.t('cod1'), 'pedir de novo devolve o mesmo link');
insert into testes.ctx values ('codt', public.link_recibo('troca', testes.v('v1')));
select isnt(testes.t('codt'), testes.t('cod1'), 'o recibo de troca tem link próprio');
select throws_ok($$ select public.link_recibo('troca', testes.v('v2')) $$, 'P0001', 'Esta venda não tem item para presente.',
  'recibo de troca exige item de presente');
select throws_ok($$ select public.link_recibo('nota', testes.v('v1')) $$, 'P0001', 'Tipo de recibo inválido.', 'tipo inválido é recusado');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
insert into testes.ctx values ('codc', public.link_recibo('venda', testes.v('vc')));

-- ---------------------------------------------------------------------------
-- Página pública
-- ---------------------------------------------------------------------------
insert into testes.ctx select 'num1', numero::text from public.vendas where id = testes.v('v1');
select testes.anonimo();
select is(public.recibo_publico(testes.t('cod1')) ->> 'numero', testes.t('num1'),
  'o link abre sem login');
select is(public.recibo_publico(testes.t('cod1')) ->> 'cliente', 'Maria', 'mostra só o primeiro nome do cliente');
select ok(public.recibo_publico(testes.t('cod1'))::text !~* '52998224725|11999990000|exemplo\.com|Souza',
  'não mostra CPF, telefone, e-mail nem o sobrenome do cliente');
select is((public.recibo_publico(testes.t('cod1')) ->> 'total')::numeric, 120.00, 'traz o total da venda');
select is(jsonb_array_length(public.recibo_publico(testes.t('cod1')) -> 'itens'), 2, 'traz os itens');
select is((public.recibo_publico(testes.t('cod1')) -> 'pagamentos' -> 0 ->> 'nome'), 'Dinheiro', 'traz o pagamento');
select is((public.recibo_publico(testes.t('cod1')) -> 'loja' ->> 'prazo_troca')::int, 30, 'traz o prazo de troca');
select is(public.recibo_publico(testes.t('cod1')) -> 'loja' ->> 'endereco', 'Rua A, 10 · São Paulo/SP', 'traz o endereço da loja');
select is(jsonb_array_length(public.recibo_publico(testes.t('codt')) -> 'itens'), 1, 'recibo de troca só com o presente');
select ok(not (public.recibo_publico(testes.t('codt')) -> 'itens' -> 0 ? 'total'), 'recibo de troca sai sem valores');
select ok(public.recibo_publico(testes.t('codt')) -> 'total' is null, 'recibo de troca sai sem total');
select is(public.recibo_publico('0123456789abcdef0123456789abcdef'), null, 'código inventado não abre recibo nenhum');
select is(public.recibo_publico('nao-e-codigo'), null, 'código em formato errado não abre recibo');
select is(public.recibo_publico(testes.t('codc')) ->> 'estado', 'cancelada', 'venda cancelada continua abrindo, com o estado');
select ok(public.recibo_publico(testes.t('codc')) ->> 'cancelada_em' is not null, 'traz a data do cancelamento');
select throws_ok($$ select count(*) from public.recibos_links $$, '42501', null, 'sem login não lê a tabela de links');
select throws_ok($$ select public.link_recibo('venda', testes.v('v1')) $$, '42501', null, 'sem login não cria link');

-- Link vencido.
select testes.sair();
update public.recibos_links set expira_em = now() - interval '1 minute' where codigo = testes.t('codc');
select testes.anonimo();
select is(public.recibo_publico(testes.t('codc')), null, 'link vencido não abre');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select isnt(public.link_recibo('venda', testes.v('vc')), testes.t('codc'), 'link vencido gera um novo ao pedir de novo');

-- ---------------------------------------------------------------------------
-- E-mail automático e manual
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
insert into testes.ctx values ('p1', public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v1'), 'automatico', true))::text);
select is((testes.t('p1')::jsonb ->> 'enviar')::boolean, true, 'cliente com e-mail e consentimento: o e-mail sai sozinho');
select is(testes.t('p1')::jsonb ->> 'destinatario', 'maria@exemplo.com', 'vai para o e-mail do cliente, em minúsculas');
select is(testes.t('p1')::jsonb -> 'loja' ->> 'nome', 'Perfumaria Um', 'remetente com o nome da loja');
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v1'), 'automatico', true)) ->> 'situacao',
  'ja_enviado', 'o automático não sai duas vezes para a mesma venda');
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v2'), 'automatico', true)) ->> 'situacao',
  'sem_consentimento', 'sem consentimento nada sai sozinho');
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v3'), 'automatico', true)) ->> 'situacao',
  'sem_email', 'venda sem cliente nada sai sozinho');
select is((select count(*)::int from public.envios_email where venda_id in (testes.v('v2'), testes.v('v3'))), 0,
  'os casos sem envio não gravam registro');
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v2'))) ->> 'destinatario',
  'joao@exemplo.com', 'o reenvio manual vale sem consentimento, a pedido do cliente');
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v3'), 'destinatario', ' Outro@Exemplo.com ')) ->> 'destinatario',
  'outro@exemplo.com', 'o caixa pode mandar para outro e-mail digitado');
select is((select email from public.clientes where id = testes.v('maria')), 'maria@exemplo.com', 'digitar outro e-mail não muda o cadastro');
select throws_ok($$ select public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v3'), 'destinatario', 'sem-arroba')) $$,
  'P0001', 'Confira o e-mail.', 'e-mail inválido é recusado');
select throws_ok($$ select public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('vc'), 'automatico', true)) $$,
  'P0001', 'Venda cancelada não gera e-mail.', 'venda cancelada não gera e-mail');

-- Resultado da Resend.
select public.concluir_email((testes.t('p1')::jsonb ->> 'id')::uuid, 're_123', null);
select testes.sair();
select is((select estado || ':' || resend_id from public.envios_email where id = (testes.t('p1')::jsonb ->> 'id')::uuid), 'enviado:re_123',
  'o envio fica registrado com o id da Resend');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
insert into testes.ctx values ('p2', public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v2')))::text);
select public.concluir_email((testes.t('p2')::jsonb ->> 'id')::uuid, null, 'Resend fora do ar');
select testes.sair();
select is((select estado || ':' || erro from public.envios_email where id = (testes.t('p2')::jsonb ->> 'id')::uuid),
  'nao_enviado:Resend fora do ar', 'falha fica como não enviado, com o motivo');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));

-- Sem chave da Resend: registra como não enviado.
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v1'), 'configurado', false)) ->> 'situacao',
  'nao_configurado', 'sem a chave da Resend o e-mail não sai e o motivo volta');

-- O caixa não lê o histórico de envios.
select is((select count(*)::int from public.envios_email), 0, 'o caixa não vê os envios');

-- ---------------------------------------------------------------------------
-- Webhooks
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select throws_ok($$ select public.webhook_email('re_123', 'email.delivered') $$, '42501', null, 'usuário logado não chama o webhook');
select testes.sair();
set local role service_role;
select is(public.webhook_email('re_123', 'email.delivered'), true, 'webhook de entrega é aceito');
select is((select estado from public.envios_email where resend_id = 're_123'), 'entregue', 'o estado vira entregue');
select public.webhook_email('re_123', 'email.sent');
select is((select estado from public.envios_email where resend_id = 're_123'), 'entregue', 'evento atrasado não rebaixa o estado');
select is(public.webhook_email('re_desconhecido', 'email.delivered'), false, 'id desconhecido é ignorado');
select is(public.webhook_email('re_123', 'email.opened'), false, 'evento sem uso é ignorado');
select public.webhook_email('re_123', 'email.bounced');
reset role;
select is((select estado from public.envios_email where resend_id = 're_123'), 'devolvido', 'bounce fica registrado');
select is((select aceita_email from public.clientes where id = testes.v('maria')), false, 'bounce desmarca o consentimento do cliente');
select ok((select email_recusado_em is not null from public.clientes where id = testes.v('maria')), 'e grava quando foi');

select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v1'), 'automatico', true)) ->> 'situacao',
  'sem_consentimento', 'depois do bounce o próximo recibo não sai sozinho');

-- ---------------------------------------------------------------------------
-- Descadastro pelo link
-- ---------------------------------------------------------------------------
select testes.sair();
update public.clientes set aceita_email = true, email_recusado_em = null where id = testes.v('maria');
select testes.anonimo();
select is(public.descadastrar_email(testes.t('cod1')), true, 'o descadastro funciona sem login');
select is(public.descadastrar_email('0123456789abcdef0123456789abcdef'), false, 'código inventado não descadastra ninguém');
select testes.sair();
select is((select aceita_email from public.clientes where id = testes.v('maria')), false, 'o descadastro desmarca o consentimento');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v1'), 'automatico', true)) ->> 'situacao',
  'sem_consentimento', 'depois do descadastro o próximo recibo não sai sozinho');

-- ---------------------------------------------------------------------------
-- Limite mensal
-- ---------------------------------------------------------------------------
select testes.sair();
insert into plataforma.limites_email (tenant_id, limite_mensal)
select testes.v('t1'), (select count(*)::int from public.envios_email where tenant_id = testes.v('t1') and estado <> 'nao_enviado');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is(public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v2'))) ->> 'situacao', 'limite',
  'acima do limite o envio é recusado');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((public.uso_email() ->> 'usados')::int >= (public.uso_email() ->> 'limite')::int, true, 'o dono vê que o limite foi atingido');
select is((select count(*)::int from public.envios_email where erro = 'Limite de e-mails do mês atingido.'), 1, 'a recusa fica registrada');
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select throws_ok($$ select public.uso_email() $$, '42501', 'O uso de e-mail é de dono e gerente.', 'o caixa não vê o uso de e-mail');

-- ---------------------------------------------------------------------------
-- WhatsApp e devolução
-- ---------------------------------------------------------------------------
select public.registrar_whatsapp('venda', testes.v('v1'));
insert into testes.ctx values ('d1', gen_random_uuid()::text);
select public.registrar_devolucao(jsonb_build_object('id', testes.v('d1'), 'venda_id', testes.v('v1'), 'cliente_id', testes.v('maria'),
  'itens', jsonb_build_array(jsonb_build_object('item_id',
    (select id from public.vendas_itens where venda_id = testes.v('v1') and variacao_id = testes.v('vA1')), 'quantidade', 1, 'estado', 'lacrado'))));
insert into testes.ctx values ('codd', public.link_recibo('devolucao', testes.v('v1'), testes.v('d1')));
select public.registrar_whatsapp('devolucao', testes.v('v1'), testes.v('d1'));
select testes.anonimo();
select is((public.recibo_publico(testes.t('codd')) -> 'devolucao' ->> 'valor_total')::numeric, 100.00, 'o comprovante de devolução abre pelo link');
select is(jsonb_array_length(public.recibo_publico(testes.t('cod1')) -> 'devolucoes'), 1, 'o recibo da venda mostra a devolução');
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((select count(*)::int from public.envios_whatsapp where venda_id = testes.v('v1')), 2, 'o uso do WhatsApp fica registrado');
select ok((select count(*) from public.envios_email) > 0, 'o dono vê os envios');

-- ---------------------------------------------------------------------------
-- Isolamento entre lojas
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select count(*)::int from public.recibos_links), 0, 'outro tenant não lê os links');
select is((select count(*)::int from public.envios_email), 0, 'outro tenant não lê os envios de e-mail');
select is((select count(*)::int from public.envios_whatsapp), 0, 'outro tenant não lê os envios de WhatsApp');
select throws_ok($$ select public.link_recibo('venda', testes.v('v1')) $$, 'P0001', 'Venda não encontrada.', 'outro tenant não cria link da venda');
select throws_ok($$ select public.preparar_email(jsonb_build_object('tipo', 'recibo', 'venda_id', testes.v('v1'))) $$,
  'P0001', 'Venda não encontrada.', 'outro tenant não manda e-mail da venda');

-- Caixa depois de fechar o caixa: não vê mais a venda.
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select public.fechar_caixa(0);
select throws_ok($$ select public.link_recibo('venda', testes.v('v2')) $$, 'P0001', 'Venda não encontrada.',
  'o caixa não pede link de venda de caixa fechado');

select * from finish();
rollback;
