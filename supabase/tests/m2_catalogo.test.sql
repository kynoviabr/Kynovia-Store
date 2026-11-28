-- Testes de RLS e regras do M2 (catálogo). Rodar com: npm test (supabase test db).
-- Cenário: loja 1 com dono, gerente e caixa; loja 2 com dono.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Auxiliares (iguais aos do M1)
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

-- ---------------------------------------------------------------------------
-- EAN
-- ---------------------------------------------------------------------------
select ok(plataforma.ean_valido('4006381333931'), 'EAN-13 válido');
select ok(plataforma.ean_valido('96385074'), 'EAN-8 válido');
select ok(plataforma.ean_valido('036000291452'), 'UPC-A válido');
select ok(not plataforma.ean_valido('4006381333932'), 'EAN-13 com dígito errado é recusado');
select ok(not plataforma.ean_valido('400638133393'), 'EAN com tamanho errado é recusado');
select is(plataforma.ler_numero('1.299,90'), 1299.90, 'lê número com milhar e vírgula');
select is(plataforma.ler_numero('R$ 89,9'), 89.90, 'lê número com R$');
select is(plataforma.ler_numero('abc'), null, 'número inválido vira null');

-- ---------------------------------------------------------------------------
-- Checklist antes do catálogo
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono1'), testes.v('t1'));
select is((public.checklist_ativacao() ->> 'produto')::boolean, false, 'checklist: sem produto no começo');

-- ---------------------------------------------------------------------------
-- Cadastro pelo dono: um produto com três volumes
-- ---------------------------------------------------------------------------
select lives_ok($$
  insert into testes.ctx values ('p1', public.salvar_produto('{
    "marca": "Maison Teste", "nome": "Água de Rosas", "tipo": "perfume", "concentracao": "edp", "genero": "feminino",
    "variacoes": [
      {"volume": "30", "ean": "4006381333931", "preco_venda": "199.90", "custo": "90"},
      {"volume": "50", "ean": "96385074", "preco_venda": "289.90", "custo": "130"},
      {"volume": "100", "codigo": "AR100", "preco_venda": "399.90", "custo": "180"}
    ]}'::jsonb)::text)
$$, 'dono cadastra produto com três volumes');

select is((select count(*)::int from public.variacoes where produto_id = testes.v('p1')), 3, 'três variações gravadas');
select is((select count(*)::int from public.variacoes_custo), 3, 'três custos gravados');
select is((select nome from public.variacoes where produto_id = testes.v('p1') and volume = 50), '50 ml', 'nome da variação vem do volume');
select is((select codigo from public.variacoes where ean = '4006381333931'), 'P000001', 'código interno gerado');
select is((select codigo from public.variacoes where volume = 100), 'AR100', 'código informado é mantido');
select is((select count(*)::int from public.marcas), 1, 'marca criada pelo nome');
select is((public.checklist_ativacao() ->> 'produto')::boolean, true, 'checklist: produto ok depois do cadastro');

select throws_ok($$
  select public.salvar_produto('{"nome": "Outro", "tipo": "perfume", "variacoes": [{"ean": "4006381333932", "preco_venda": "10"}]}'::jsonb)
$$, 'P0001', 'EAN inválido. Confira os números.', 'EAN com dígito errado é recusado no cadastro');

select throws_like($$
  select public.salvar_produto('{"nome": "Outro", "tipo": "perfume", "variacoes": [{"ean": "4006381333931", "preco_venda": "10"}]}'::jsonb)
$$, 'Este EAN já está no produto%', 'EAN repetido no tenant é recusado');

select throws_ok($$
  select public.salvar_produto('{"nome": "Sem preço", "tipo": "cosmetico", "variacoes": [{"volume": "10"}]}'::jsonb)
$$, 'P0001', 'Variação ativa precisa de preço de venda.', 'variação ativa sem preço é recusada');

select throws_ok($$
  select public.salvar_produto('{"marca": "maison teste", "nome": "água de rosas", "tipo": "perfume", "concentracao": "edp", "variacoes": [{"preco_venda": "10"}]}'::jsonb)
$$, 'P0001', 'Já existe um produto com este nome, marca e concentração.', 'produto duplicado por marca, nome e concentração é recusado');

-- Histórico: mudança de preço e de custo
select lives_ok(format($$
  select public.salvar_produto(jsonb_build_object(
    'id', %L, 'marca', 'Maison Teste', 'nome', 'Água de Rosas', 'tipo', 'perfume', 'concentracao', 'edp', 'genero', 'feminino',
    'variacoes', (select jsonb_agg(jsonb_build_object(
      'id', v.id, 'volume', v.volume, 'ean', v.ean, 'codigo', v.codigo,
      'preco_venda', case when v.volume = 30 then 219.90 else v.preco_venda end,
      'custo', case when v.volume = 30 then 95 else c.custo end
    )) from public.variacoes v join public.variacoes_custo c on c.variacao_id = v.id where v.produto_id = %L)
  ))
$$, testes.v('p1'), testes.v('p1')), 'dono muda preço e custo do 30 ml');
select is((select count(*)::int from public.historico_precos where campo = 'preco'), 1, 'mudança de preço grava histórico');
select is((select valor_anterior from public.historico_precos where campo = 'preco'), 199.90, 'histórico guarda o preço anterior');
select is((select count(*)::int from public.historico_precos where campo = 'custo'), 1, 'mudança de custo grava histórico');

-- Variação inativa
update public.variacoes set ativo = false where codigo = 'AR100';
select is((select count(*)::int from public.variacoes where produto_id = testes.v('p1')), 3, 'dono vê variação inativa');

-- Busca
select is((select count(*)::int from public.buscar_catalogo('agua')), 1, 'busca sem acento encontra o produto');
select is((select count(*)::int from public.buscar_catalogo('maison')), 1, 'busca pela marca');
select is((select count(*)::int from public.buscar_catalogo('96385074')), 1, 'busca pelo EAN');
select is((select count(*)::int from public.buscar_catalogo('ar100')), 1, 'busca pelo código interno, sem diferenciar maiúsculas');
select is((select count(*)::int from public.buscar_catalogo('inexistente')), 0, 'busca sem resultado');

-- Foto no Storage
select lives_ok(format($$insert into storage.objects (bucket_id, name) values ('produtos', '%s/produto/%s/foto.jpg')$$,
  testes.t('t1'), testes.t('p1')), 'dono envia foto do produto');
select testes.sair();

-- ---------------------------------------------------------------------------
-- Caixa: consulta sem custo e sem edição
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('caixa1'), testes.v('t1'));
select is((select count(*)::int from public.produtos), 1, 'caixa lê o produto');
select is((select preco_venda from public.variacoes where ean = '96385074'), 289.90, 'caixa lê o preço');
select is((select count(*)::int from public.variacoes where produto_id = testes.v('p1')), 2, 'caixa não vê variação inativa');
select is((select count(*)::int from public.variacoes_custo), 0, 'caixa não lê custo');
select is((select count(*)::int from public.historico_precos), 0, 'caixa não lê histórico de preço');
select is((select count(*)::int from public.buscar_catalogo('ar100')), 0, 'busca do caixa não acha variação inativa');
select throws_ok($$select public.salvar_produto('{"nome": "Caixa", "tipo": "outro", "variacoes": [{"preco_venda": "1"}]}'::jsonb)$$,
  '42501', null, 'caixa não cadastra produto');
select throws_ok($$insert into public.produtos (nome, tipo) values ('Direto', 'outro')$$, '42501', null, 'caixa não insere produto direto');
update public.variacoes set preco_venda = 1 where ean = '96385074';
select throws_ok($$select public.importar_catalogo('[]'::jsonb, false)$$, '42501', null, 'caixa não importa planilha');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('produtos', '%s/produto/x/caixa.jpg')$$, testes.t('t1')),
  '42501', null, 'caixa não envia foto');
select is((select count(*)::int from storage.objects where bucket_id = 'produtos'), 1, 'caixa vê a foto da própria loja');
select testes.sair();
select is((select preco_venda from public.variacoes where ean = '96385074' and tenant_id = testes.v('t1')), 289.90, 'update de preço pelo caixa não teve efeito');

-- ---------------------------------------------------------------------------
-- Gerente cadastra
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('gerente1'), testes.v('t1'));
select lives_ok($$
  select public.salvar_produto('{"nome": "Necessaire", "tipo": "acessorio", "variacoes": [{"preco_venda": "49,90"}]}'::jsonb)
$$, 'gerente cadastra produto sem volume');
select is((select v.nome from public.variacoes v join public.produtos p on p.id = v.produto_id where p.nome = 'Necessaire'), 'Única',
  'produto sem volume tem variação Única');
select is((select count(*)::int from public.variacoes_custo), 3, 'gerente lê custo');
select testes.sair();

-- ---------------------------------------------------------------------------
-- Isolamento entre tenants
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono2'), testes.v('t2'));
select is((select count(*)::int from public.produtos), 0, 'dono 2 não lê produtos da loja 1');
select is((select count(*)::int from public.variacoes), 0, 'dono 2 não lê variações da loja 1');
select is((select count(*)::int from public.variacoes_custo), 0, 'dono 2 não lê custos da loja 1');
select is((select count(*)::int from public.marcas), 0, 'dono 2 não lê marcas da loja 1');
select is((select count(*)::int from public.buscar_catalogo('agua')), 0, 'busca do dono 2 não acha produto da loja 1');
select is((select count(*)::int from storage.objects where bucket_id = 'produtos'), 0, 'dono 2 não vê foto da loja 1');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('produtos', '%s/produto/x/invasao.jpg')$$, testes.t('t1')),
  '42501', null, 'dono 2 não envia foto na pasta da loja 1');
select lives_ok($$
  select public.salvar_produto('{"nome": "Mesmo EAN", "tipo": "perfume", "variacoes": [{"ean": "4006381333931", "preco_venda": "10"}]}'::jsonb)
$$, 'mesmo EAN em outro tenant é aceito');
select is((select codigo from public.variacoes), 'P000001', 'código interno é sequencial por tenant');
update public.variacoes set preco_venda = 1 where tenant_id = testes.v('t1');
select throws_ok(format($$insert into public.produtos (tenant_id, loja_id, nome, tipo) values (%L, %L, 'Invasão', 'outro')$$,
  testes.v('t1'), testes.v('l1')), '42501', null, 'dono 2 não insere produto na loja 1');
select testes.sair();
select is((select preco_venda from public.variacoes where ean = '96385074' and tenant_id = testes.v('t1')), 289.90, 'update na loja 1 pelo dono 2 não teve efeito');

-- ---------------------------------------------------------------------------
-- Importação por planilha
-- ---------------------------------------------------------------------------
select testes.entrar(testes.v('dono1'), testes.v('t1'));
insert into testes.ctx values ('planilha', $$[
  {"linha": 2, "marca": "Casa Nova", "nome": "Brisa", "tipo": "perfume", "concentracao": "edt", "volume": "50", "ean": "5901234123457", "preco_venda": "129,90", "custo": "60"},
  {"linha": 3, "marca": "Casa Nova", "nome": "Brisa", "tipo": "perfume", "concentracao": "edt", "volume": "100", "preco_venda": "189,90"},
  {"linha": 4, "marca": "Casa Nova", "nome": "Erro EAN", "tipo": "perfume", "volume": "50", "ean": "5901234123458", "preco_venda": "10"},
  {"linha": 5, "marca": "Casa Nova", "nome": "Sem preço", "tipo": "cosmetico", "volume": "200"},
  {"linha": 6, "marca": "Casa Nova", "nome": "Repetido", "tipo": "perfume", "ean": "5901234123457", "preco_venda": "10"},
  {"linha": 7, "marca": "Maison Teste", "nome": "Água de Rosas", "tipo": "perfume", "concentracao": "edp", "volume": "50", "ean": "96385074", "preco_venda": "299,90"},
  {"linha": 8, "nome": "Hidratante", "tipo": "corpo", "volume": "250", "preco_venda": "59,9", "ativo": "não"}
]$$);

select is(
  (select jsonb_build_object('p', r -> 'produtos_novos', 'n', r -> 'variacoes_novas', 'a', r -> 'variacoes_atualizadas', 'e', jsonb_array_length(r -> 'erros'))
   from public.importar_catalogo(testes.t('planilha')::jsonb, false) r),
  '{"p": 2, "n": 3, "a": 1, "e": 3}'::jsonb,
  'prévia conta produtos, variações novas, atualizadas e erros');
select is((select count(*)::int from public.produtos), 2, 'prévia não grava nada');
select is(
  (select jsonb_agg(e -> 'linha' order by (e ->> 'linha')::int) from jsonb_array_elements(public.importar_catalogo(testes.t('planilha')::jsonb, false) -> 'erros') e),
  '[4, 5, 6]'::jsonb, 'prévia aponta as linhas com erro');

select is(
  (select jsonb_build_object('p', r -> 'produtos_novos', 'n', r -> 'variacoes_novas', 'a', r -> 'variacoes_atualizadas', 'e', jsonb_array_length(r -> 'erros'))
   from public.importar_catalogo(testes.t('planilha')::jsonb, true, 'catalogo.xlsx') r),
  '{"p": 2, "n": 3, "a": 1, "e": 3}'::jsonb,
  'importação grava só as linhas válidas');
select is((select count(*)::int from public.produtos), 4, 'dois produtos novos gravados');
select is((select count(*)::int from public.variacoes v join public.produtos p on p.id = v.produto_id where p.nome = 'Brisa'), 2,
  'linhas do mesmo produto viram um produto com duas variações');
select is((select preco_venda from public.variacoes where ean = '96385074'), 299.90, 'linha com EAN existente atualiza o preço');
select is((select v.ativo from public.variacoes v join public.produtos p on p.id = v.produto_id where p.nome = 'Hidratante'), false,
  'linha com ativo = não grava inativa');
select is((select count(*)::int from public.importacoes_catalogo), 1, 'importação fica registrada');

select is(
  (select jsonb_build_object('p', r -> 'produtos_novos', 'n', r -> 'variacoes_novas', 'a', r -> 'variacoes_atualizadas')
   from public.importar_catalogo(testes.t('planilha')::jsonb, true, 'catalogo.xlsx') r),
  '{"p": 0, "n": 0, "a": 4}'::jsonb,
  'reimportar a mesma planilha atualiza em vez de duplicar');
select is((select count(*)::int from public.variacoes), 7, 'nenhuma variação duplicada');

-- Inativar o produto inativa as variações
update public.produtos set ativo = false where id = testes.v('p1');
select is((select count(*)::int from public.variacoes where produto_id = testes.v('p1') and ativo), 0,
  'inativar o produto inativa as variações');
select throws_ok(format($$update public.variacoes set ativo = true where produto_id = %L$$, testes.v('p1')),
  'P0001', 'Ative o produto antes de ativar a variação.', 'variação não ativa com produto inativo');
select testes.sair();

-- Anônimo
set local role anon;
select throws_ok('select 1 from public.produtos', '42501', null, 'anônimo não acessa produtos');
select throws_ok($$select public.buscar_catalogo('a')$$, '42501', null, 'anônimo não chama a busca');
reset role;

select * from finish();
rollback;
