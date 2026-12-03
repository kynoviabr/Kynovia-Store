-- M1: funções de convite, equipe e onboarding.
--
-- Fluxo do MVP (onboarding assistido):
--   1. A equipe Kynovia cria o tenant e convida o dono (admin_criar_tenant).
--   2. O dono entra com Google ou e-mail e aceita o convite. A loja nasce em
--      "configurando", já com categorias de despesa, formas de pagamento e e-mail padrão.
--   3. O dono convida gerente e caixas. Ninguém entra numa loja sem convite.
--
-- Todas as funções públicas são security definer com search_path vazio e checam
-- o papel de quem chama. O tenant sempre vem da sessão, nunca de parâmetro.

-- ---------------------------------------------------------------------------
-- Auxiliares internas (schema plataforma, sem acesso pela API)
-- ---------------------------------------------------------------------------

create or replace function plataforma.registrar(
  p_tenant uuid, p_acao text, p_alvo text default null, p_dados jsonb default '{}'::jsonb, p_motivo text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into plataforma.auditoria (tenant_id, quem, acao, alvo, motivo, dados)
  values (p_tenant, auth.uid(), p_acao, p_alvo, p_motivo, coalesce(p_dados, '{}'::jsonb));
$$;

create or replace function plataforma.email_da_sessao()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email) from auth.users u where u.id = auth.uid()
$$;

create or replace function plataforma.hash_token(p_token text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select sha256(convert_to(p_token, 'UTF8'))
$$;

-- Cria um convite novo e cancela o pendente do mesmo e-mail. Devolve o token aberto.
create or replace function plataforma.criar_convite(p_tenant uuid, p_email text, p_papel text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_id uuid;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.' using errcode = 'P0001', hint = 'email_invalido';
  end if;
  if p_papel not in ('dono', 'gerente', 'caixa') then
    raise exception 'Papel inválido.' using errcode = 'P0001', hint = 'papel_invalido';
  end if;
  if exists (
    select 1 from public.usuarios_loja ul
    where ul.tenant_id = p_tenant and lower(ul.email) = v_email and ul.estado = 'ativo'
  ) then
    raise exception 'Esta pessoa já faz parte da equipe.' using errcode = 'P0001', hint = 'ja_na_equipe';
  end if;

  update plataforma.convites
     set cancelado_em = now()
   where tenant_id = p_tenant and email = v_email and aceito_em is null and cancelado_em is null;

  insert into plataforma.convites (tenant_id, email, papel, token_hash, convidado_por)
  values (p_tenant, v_email, p_papel, plataforma.hash_token(v_token), auth.uid())
  returning id into v_id;

  perform plataforma.registrar(p_tenant, 'convite.criado', v_id::text, jsonb_build_object('email', v_email, 'papel', p_papel));

  return jsonb_build_object('convite_id', v_id, 'token', v_token, 'email', v_email, 'papel', p_papel);
end;
$$;

-- Cria a loja do tenant, com os padrões do onboarding.
create or replace function plataforma.provisionar_loja(p_tenant uuid, p_email_dono text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_nome text;
begin
  select t.nome into v_nome from plataforma.tenants t where t.id = p_tenant;

  insert into public.lojas (tenant_id, nome, remetente_nome, email_resposta)
  values (p_tenant, v_nome, v_nome, p_email_dono)
  returning id into v_loja;

  insert into public.categorias_despesa (tenant_id, loja_id, nome)
  select p_tenant, v_loja, n
  from unnest(array[
    'Aluguel', 'Energia', 'Água', 'Internet e telefone', 'Salários', 'Comissões',
    'Impostos e taxas', 'Fornecedores', 'Tarifas de cartão', 'Embalagens',
    'Marketing', 'Manutenção', 'Outras despesas'
  ]) as n;

  insert into public.formas_pagamento (tenant_id, loja_id, nome, tipo, ativa)
  values
    (p_tenant, v_loja, 'Dinheiro', 'dinheiro', true),
    (p_tenant, v_loja, 'Pix', 'pix', true),
    (p_tenant, v_loja, 'Cartão de débito', 'debito', true),
    (p_tenant, v_loja, 'Cartão de crédito', 'credito', true),
    (p_tenant, v_loja, 'Fiado', 'fiado', false);

  perform plataforma.registrar(p_tenant, 'loja.criada', v_loja::text);
  return v_loja;
end;
$$;

-- Aceita um convite já localizado. Devolve {ok, motivo, ...}.
create or replace function plataforma.aceitar(p_convite plataforma.convites)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_email text := plataforma.email_da_sessao();
  v_loja uuid;
  v_nome text;
begin
  if v_usuario is null then
    return jsonb_build_object('ok', false, 'motivo', 'sem_sessao');
  end if;
  if p_convite.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'invalido');
  end if;
  if p_convite.aceito_em is not null then
    return jsonb_build_object('ok', false, 'motivo', 'ja_aceito');
  end if;
  if p_convite.cancelado_em is not null then
    return jsonb_build_object('ok', false, 'motivo', 'cancelado');
  end if;
  if p_convite.expira_em < now() then
    return jsonb_build_object('ok', false, 'motivo', 'expirado', 'convite_id', p_convite.id);
  end if;
  if v_email is distinct from p_convite.email then
    return jsonb_build_object('ok', false, 'motivo', 'email_diferente', 'email_convite', p_convite.email);
  end if;
  if exists (select 1 from public.usuarios_loja ul where ul.usuario_id = v_usuario and ul.estado = 'ativo') then
    return jsonb_build_object('ok', false, 'motivo', 'ja_vinculado');
  end if;

  select l.id into v_loja from public.lojas l where l.tenant_id = p_convite.tenant_id;
  if v_loja is null then
    if p_convite.papel <> 'dono' then
      return jsonb_build_object('ok', false, 'motivo', 'loja_nao_criada');
    end if;
    v_loja := plataforma.provisionar_loja(p_convite.tenant_id, v_email);
  end if;

  select coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')
    into v_nome
  from auth.users u where u.id = v_usuario;

  insert into public.usuarios_loja (tenant_id, loja_id, usuario_id, email, nome, papel)
  values (p_convite.tenant_id, v_loja, v_usuario, v_email, v_nome, p_convite.papel)
  on conflict (tenant_id, usuario_id) do update
    set estado = 'ativo', papel = excluded.papel, removido_em = null,
        email = excluded.email, nome = coalesce(excluded.nome, public.usuarios_loja.nome);

  update plataforma.convites set aceito_em = now(), aceito_por = v_usuario where id = p_convite.id;

  perform plataforma.registrar(p_convite.tenant_id, 'convite.aceito', p_convite.id::text,
    jsonb_build_object('papel', p_convite.papel));

  return jsonb_build_object('ok', true, 'loja_id', v_loja, 'papel', p_convite.papel);
end;
$$;

revoke all on all functions in schema plataforma from public, anon;
-- As funções de sessão continuam liberadas para authenticated (migração anterior).
grant execute on function plataforma.tenant_atual() to authenticated;
grant execute on function plataforma.loja_atual() to authenticated;
grant execute on function plataforma.papel_atual() to authenticated;
grant execute on function plataforma.eh_admin_kynovia() to authenticated;
grant execute on function plataforma.custom_access_token_hook(jsonb) to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- Funções públicas (chamadas pelo app via RPC)
-- ---------------------------------------------------------------------------

-- Dono convida gerente, caixa ou outro dono.
create or replace function public.convidar(p_email text, p_papel text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
begin
  if v_tenant is null or plataforma.papel_atual() <> 'dono' then
    raise exception 'Só o dono pode convidar pessoas.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  return plataforma.criar_convite(v_tenant, p_email, p_papel);
end;
$$;

-- Reenvio: novo token, novo prazo de 7 dias. O convite anterior deixa de valer.
create or replace function public.reenviar_convite(p_convite_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_convite plataforma.convites;
begin
  if v_tenant is null or plataforma.papel_atual() <> 'dono' then
    raise exception 'Só o dono pode reenviar convites.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  select * into v_convite from plataforma.convites c
  where c.id = p_convite_id and c.tenant_id = v_tenant and c.aceito_em is null;
  if not found then
    raise exception 'Convite não encontrado.' using errcode = 'P0001', hint = 'nao_encontrado';
  end if;
  -- Cancela este convite mesmo que já tenha expirado ou sido cancelado.
  update plataforma.convites set cancelado_em = coalesce(cancelado_em, now()) where id = v_convite.id;
  return plataforma.criar_convite(v_tenant, v_convite.email, v_convite.papel);
end;
$$;

create or replace function public.cancelar_convite(p_convite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
begin
  if v_tenant is null or plataforma.papel_atual() <> 'dono' then
    raise exception 'Só o dono pode cancelar convites.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  update plataforma.convites set cancelado_em = now()
  where id = p_convite_id and tenant_id = v_tenant and aceito_em is null and cancelado_em is null;
  if not found then
    raise exception 'Convite não encontrado ou já encerrado.' using errcode = 'P0001', hint = 'nao_encontrado';
  end if;
  perform plataforma.registrar(v_tenant, 'convite.cancelado', p_convite_id::text);
end;
$$;

-- Convites para o e-mail de quem está logado (tela "aguardando convite").
create or replace function public.meus_convites()
returns table (id uuid, loja_nome text, papel text, expira_em timestamptz, estado text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, coalesce(l.nome, t.nome), c.papel, c.expira_em,
         case when c.expira_em < now() then 'expirado' else 'pendente' end
  from plataforma.convites c
  join plataforma.tenants t on t.id = c.tenant_id
  left join public.lojas l on l.tenant_id = c.tenant_id
  where c.email = plataforma.email_da_sessao()
    and c.aceito_em is null
    and c.cancelado_em is null
  order by c.criado_em desc
$$;

create or replace function public.aceitar_convite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_convite plataforma.convites;
begin
  select * into v_convite from plataforma.convites c where c.token_hash = plataforma.hash_token(p_token);
  return plataforma.aceitar(v_convite);
end;
$$;

create or replace function public.aceitar_convite_por_id(p_convite_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_convite plataforma.convites;
begin
  -- Só acha convites do próprio e-mail: sem vazamento de convites de terceiros.
  select * into v_convite from plataforma.convites c
  where c.id = p_convite_id and c.email = plataforma.email_da_sessao();
  return plataforma.aceitar(v_convite);
end;
$$;

-- Quem recebeu um convite vencido avisa o dono, que vê o pedido na tela de convites.
create or replace function public.pedir_novo_convite(p_token text default null, p_convite_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_convite plataforma.convites;
begin
  if p_token is not null then
    select * into v_convite from plataforma.convites c where c.token_hash = plataforma.hash_token(p_token);
  else
    select * into v_convite from plataforma.convites c
    where c.id = p_convite_id and c.email = plataforma.email_da_sessao();
  end if;
  if v_convite.id is null or v_convite.aceito_em is not null then
    return jsonb_build_object('ok', false);
  end if;
  update plataforma.convites set novo_pedido_em = now() where id = v_convite.id;
  perform plataforma.registrar(v_convite.tenant_id, 'convite.novo_pedido', v_convite.id::text);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.trocar_papel(p_vinculo_id uuid, p_papel text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_antigo text;
begin
  if v_tenant is null or plataforma.papel_atual() <> 'dono' then
    raise exception 'Só o dono pode trocar papéis.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  if p_papel not in ('dono', 'gerente', 'caixa') then
    raise exception 'Papel inválido.' using errcode = 'P0001', hint = 'papel_invalido';
  end if;
  select ul.papel into v_antigo from public.usuarios_loja ul
  where ul.id = p_vinculo_id and ul.tenant_id = v_tenant and ul.estado = 'ativo';
  if not found then
    raise exception 'Pessoa não encontrada na equipe.' using errcode = 'P0001', hint = 'nao_encontrado';
  end if;
  -- O gatilho garantir_dono impede que a loja fique sem dono.
  update public.usuarios_loja set papel = p_papel where id = p_vinculo_id;
  perform plataforma.registrar(v_tenant, 'usuario.papel_trocado', p_vinculo_id::text,
    jsonb_build_object('de', v_antigo, 'para', p_papel));
end;
$$;

create or replace function public.remover_usuario(p_vinculo_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_alvo uuid;
begin
  if v_tenant is null or plataforma.papel_atual() <> 'dono' then
    raise exception 'Só o dono pode remover pessoas.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  select ul.usuario_id into v_alvo from public.usuarios_loja ul
  where ul.id = p_vinculo_id and ul.tenant_id = v_tenant and ul.estado = 'ativo';
  if not found then
    raise exception 'Pessoa não encontrada na equipe.' using errcode = 'P0001', hint = 'nao_encontrado';
  end if;
  if v_alvo = auth.uid() then
    raise exception 'Você não pode remover a si mesmo.' using errcode = 'P0001', hint = 'remover_a_si';
  end if;

  update public.usuarios_loja set estado = 'removido', removido_em = now() where id = p_vinculo_id;
  -- Revoga as sessões: o próximo refresh falha e a pessoa precisa entrar de novo.
  delete from auth.sessions where user_id = v_alvo;

  perform plataforma.registrar(v_tenant, 'usuario.removido', p_vinculo_id::text);
end;
$$;

-- Pré-requisitos da etapa 8. Produto depende do M2 (Catálogo): enquanto a tabela
-- public.produtos não existir, o item aparece como indisponível.
create or replace function public.checklist_ativacao()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_caixa boolean;
  v_forma boolean;
  v_produto boolean := false;
  v_catalogo boolean := to_regclass('public.produtos') is not null;
begin
  if v_tenant is null then
    raise exception 'Sem loja na sessão.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  select exists (select 1 from public.usuarios_loja where tenant_id = v_tenant and papel = 'caixa' and estado = 'ativo')
    into v_caixa;
  select exists (select 1 from public.formas_pagamento where tenant_id = v_tenant and ativa)
    into v_forma;
  if v_catalogo then
    execute 'select exists (select 1 from public.produtos where tenant_id = $1)' into v_produto using v_tenant;
  end if;
  return jsonb_build_object(
    'caixa', v_caixa,
    'forma_pagamento', v_forma,
    'produto', v_produto,
    'catalogo_disponivel', v_catalogo,
    'completo', v_caixa and v_forma and v_produto
  );
end;
$$;

create or replace function public.ativar_loja()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_check jsonb;
begin
  if v_tenant is null or plataforma.papel_atual() <> 'dono' then
    raise exception 'Só o dono pode ativar a loja.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  v_check := public.checklist_ativacao();
  if not (v_check ->> 'completo')::boolean then
    raise exception 'Ainda faltam itens do checklist.' using errcode = 'P0001', hint = 'checklist_incompleto';
  end if;
  update public.lojas set estado = 'ativo', ativada_em = now(), etapa_concluida = 8
  where tenant_id = v_tenant and estado = 'configurando';
  perform plataforma.registrar(v_tenant, 'loja.ativada', null);
end;
$$;

-- Equipe Kynovia: cria o tenant e convida o dono. Também aceita a chave de serviço
-- (scripts de implantação), que nunca vai para o navegador.
create or replace function public.admin_criar_tenant(p_nome text, p_email_dono text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid;
  v_convite jsonb;
begin
  if not plataforma.eh_admin_kynovia() and coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Só a equipe Kynovia pode criar lojas.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  insert into plataforma.tenants (nome, criado_por) values (trim(p_nome), auth.uid()) returning id into v_tenant;
  perform plataforma.registrar(v_tenant, 'tenant.criado', v_tenant::text);
  v_convite := plataforma.criar_convite(v_tenant, p_email_dono, 'dono');
  return v_convite || jsonb_build_object('tenant_id', v_tenant);
end;
$$;

-- Equipe Kynovia: registra o motivo antes de ver dados de um tenant.
create or replace function public.admin_registrar_acesso(p_tenant uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not plataforma.eh_admin_kynovia() then
    raise exception 'Acesso restrito à equipe Kynovia.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Informe o motivo do acesso.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  perform plataforma.registrar(p_tenant, 'admin.acesso', p_tenant::text, '{}'::jsonb, trim(p_motivo));
end;
$$;

-- Execução: nada para anon; o app logado chama via RPC.
revoke all on function
  public.convidar(text, text),
  public.reenviar_convite(uuid),
  public.cancelar_convite(uuid),
  public.meus_convites(),
  public.aceitar_convite(text),
  public.aceitar_convite_por_id(uuid),
  public.pedir_novo_convite(text, uuid),
  public.trocar_papel(uuid, text),
  public.remover_usuario(uuid),
  public.checklist_ativacao(),
  public.ativar_loja(),
  public.admin_criar_tenant(text, text),
  public.admin_registrar_acesso(uuid, text)
from public, anon;

grant execute on function
  public.convidar(text, text),
  public.reenviar_convite(uuid),
  public.cancelar_convite(uuid),
  public.meus_convites(),
  public.aceitar_convite(text),
  public.aceitar_convite_por_id(uuid),
  public.pedir_novo_convite(text, uuid),
  public.trocar_papel(uuid, text),
  public.remover_usuario(uuid),
  public.checklist_ativacao(),
  public.ativar_loja(),
  public.admin_criar_tenant(text, text),
  public.admin_registrar_acesso(uuid, text)
to authenticated;

grant execute on function public.admin_criar_tenant(text, text) to service_role;
