-- M1: identidade e onboarding. Tabelas, papéis e RLS por tenant.
--
-- Modelo:
--   plataforma.tenants     -> cliente da Kynovia (no MVP, um tenant tem uma loja)
--   public.lojas           -> a loja (unidade), com tenant_id
--   public.usuarios_loja   -> vínculo usuário x loja, com papel
--   plataforma.convites    -> convites de equipe (token guardado só como hash)
--   plataforma.auditoria   -> registro de ações sensíveis e acesso de admin Kynovia
--
-- O schema "plataforma" não é exposto na API REST. A leitura que o app precisa
-- passa por views com security_invoker ou por funções com checagem de papel.
--
-- Regra de ouro: o tenant vem do token da sessão (claim tenant_id, colocado pelo
-- hook) e é confirmado contra um vínculo ativo em usuarios_loja. Assim a remoção
-- de um usuário corta o acesso a dados na hora, mesmo com o token ainda válido.

create schema if not exists plataforma;
revoke all on schema plataforma from public, anon;
grant usage on schema plataforma to authenticated, service_role, supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- Tabelas da plataforma
-- ---------------------------------------------------------------------------

create table plataforma.tenants (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 120),
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now()
);

-- Equipe Kynovia com papel de plataforma. Só vale com login Google do domínio
-- configurado em plataforma.configuracoes (chave dominio_admin).
create table plataforma.admins_kynovia (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);

create table plataforma.configuracoes (
  chave text primary key,
  valor text not null
);

-- ---------------------------------------------------------------------------
-- Tabelas do tenant
-- ---------------------------------------------------------------------------

create table public.lojas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references plataforma.tenants (id) on delete restrict,
  nome text not null check (length(trim(nome)) between 2 and 120),
  tipo_documento text check (tipo_documento in ('cpf', 'cnpj')),
  documento text check (documento ~ '^[0-9]{11}$|^[0-9]{14}$'),
  cep text check (cep ~ '^[0-9]{8}$'),
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf text check (uf ~ '^[A-Z]{2}$'),
  telefone text check (telefone ~ '^[0-9]{10,11}$'),
  logo_path text,
  -- Fiscal: emissão desligada até haver CNPJ (M10).
  emissao_fiscal_ativa boolean not null default false,
  -- E-mail de envio: domínio da Kynovia, remetente e resposta da loja.
  remetente_nome text,
  email_resposta text check (email_resposta ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- Onboarding: última etapa concluída (1 a 8).
  etapa_concluida smallint not null default 1 check (etapa_concluida between 1 and 8),
  estado text not null default 'configurando' check (estado in ('configurando', 'ativo', 'suspenso')),
  ativada_em timestamptz,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  constraint documento_com_tipo check ((documento is null) = (tipo_documento is null)),
  constraint documento_tamanho check (
    tipo_documento is null
    or (tipo_documento = 'cpf' and length(documento) = 11)
    or (tipo_documento = 'cnpj' and length(documento) = 14)
  )
);

create table public.usuarios_loja (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  -- E-mail e nome copiados no vínculo, para a tela de equipe (auth.users não é exposto).
  email text not null,
  nome text,
  papel text not null check (papel in ('dono', 'gerente', 'caixa')),
  estado text not null default 'ativo' check (estado in ('ativo', 'removido')),
  removido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (tenant_id, usuario_id)
);
-- MVP: um usuário tem no máximo um vínculo ativo.
create unique index usuarios_loja_um_ativo on public.usuarios_loja (usuario_id) where estado = 'ativo';
create index usuarios_loja_loja_id on public.usuarios_loja (loja_id);
create index usuarios_loja_tenant_papel on public.usuarios_loja (tenant_id, papel) where estado = 'ativo';

create table plataforma.convites (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  papel text not null check (papel in ('dono', 'gerente', 'caixa')),
  -- Só o hash SHA-256 do token. O token aberto sai uma vez, para o link do e-mail.
  token_hash bytea not null unique,
  convidado_por uuid references auth.users (id) on delete set null,
  expira_em timestamptz not null default now() + interval '7 days',
  aceito_em timestamptz,
  aceito_por uuid references auth.users (id) on delete set null,
  cancelado_em timestamptz,
  novo_pedido_em timestamptz,
  criado_em timestamptz not null default now()
);
create index convites_tenant_id on plataforma.convites (tenant_id);
create index convites_email_pendente on plataforma.convites (email) where aceito_em is null and cancelado_em is null;
-- Um convite pendente por e-mail em cada tenant. O reenvio cancela o anterior.
create unique index convites_um_pendente on plataforma.convites (tenant_id, email)
  where aceito_em is null and cancelado_em is null;

create table plataforma.auditoria (
  id bigint generated always as identity primary key,
  tenant_id uuid references plataforma.tenants (id) on delete set null,
  quem uuid references auth.users (id) on delete set null,
  acao text not null,
  alvo text,
  motivo text,
  dados jsonb not null default '{}'::jsonb,
  criada_em timestamptz not null default now()
);
create index auditoria_tenant_criada on plataforma.auditoria (tenant_id, criada_em desc);

-- Listas provisionadas na criação da loja (etapa 7 e checklist da etapa 8).
create table public.categorias_despesa (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 60),
  ativa boolean not null default true,
  criada_em timestamptz not null default now(),
  unique (loja_id, nome)
);
create index categorias_despesa_tenant on public.categorias_despesa (tenant_id);

create table public.formas_pagamento (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 60),
  tipo text not null check (tipo in ('dinheiro', 'pix', 'debito', 'credito', 'fiado', 'outro')),
  ativa boolean not null default true,
  criada_em timestamptz not null default now(),
  unique (loja_id, nome)
);
create index formas_pagamento_tenant on public.formas_pagamento (tenant_id);

-- ---------------------------------------------------------------------------
-- Funções de sessão usadas pelas políticas
-- ---------------------------------------------------------------------------
-- security definer: leem usuarios_loja sem cair na própria RLS (evita recursão).
-- Ficam no schema plataforma, que não é exposto na API.

create or replace function plataforma.tenant_atual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ul.tenant_id
  from public.usuarios_loja ul
  where ul.usuario_id = auth.uid()
    and ul.estado = 'ativo'
    and ul.tenant_id = nullif(auth.jwt() ->> 'tenant_id', '')::uuid
$$;

create or replace function plataforma.loja_atual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ul.loja_id
  from public.usuarios_loja ul
  where ul.usuario_id = auth.uid()
    and ul.estado = 'ativo'
    and ul.tenant_id = nullif(auth.jwt() ->> 'tenant_id', '')::uuid
$$;

-- Papel lido do banco, não do token: troca de papel vale na próxima consulta.
create or replace function plataforma.papel_atual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select ul.papel
  from public.usuarios_loja ul
  where ul.usuario_id = auth.uid()
    and ul.estado = 'ativo'
    and ul.tenant_id = nullif(auth.jwt() ->> 'tenant_id', '')::uuid
$$;

create or replace function plataforma.eh_admin_kynovia()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from plataforma.admins_kynovia a
    join auth.identities i on i.user_id = a.usuario_id and i.provider = 'google'
    join plataforma.configuracoes c on c.chave = 'dominio_admin'
    where a.usuario_id = auth.uid()
      and lower(split_part(i.identity_data ->> 'email', '@', 2)) = lower(c.valor)
  )
$$;

revoke all on function plataforma.tenant_atual() from public, anon;
revoke all on function plataforma.loja_atual() from public, anon;
revoke all on function plataforma.papel_atual() from public, anon;
revoke all on function plataforma.eh_admin_kynovia() from public, anon;
grant execute on function plataforma.tenant_atual() to authenticated;
grant execute on function plataforma.loja_atual() to authenticated;
grant execute on function plataforma.papel_atual() to authenticated;
grant execute on function plataforma.eh_admin_kynovia() to authenticated;

-- ---------------------------------------------------------------------------
-- Regras de integridade
-- ---------------------------------------------------------------------------

-- A loja nunca fica sem dono ativo.
create or replace function plataforma.garantir_dono()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.papel = 'dono' and old.estado = 'ativo' then
    if not exists (
      select 1 from public.usuarios_loja ul
      where ul.tenant_id = old.tenant_id and ul.papel = 'dono' and ul.estado = 'ativo'
    ) then
      raise exception 'A loja precisa ter pelo menos um dono.'
        using errcode = 'P0001', hint = 'sem_dono';
    end if;
  end if;
  return null;
end;
$$;

create trigger usuarios_loja_garantir_dono
  after update or delete on public.usuarios_loja
  for each row execute function plataforma.garantir_dono();

create or replace function plataforma.tocar_atualizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'lojas' then
    new.atualizada_em := now();
  else
    new.atualizado_em := now();
  end if;
  return new;
end;
$$;

create trigger lojas_atualizada before update on public.lojas
  for each row execute function plataforma.tocar_atualizado();
create trigger usuarios_loja_atualizado before update on public.usuarios_loja
  for each row execute function plataforma.tocar_atualizado();

-- ---------------------------------------------------------------------------
-- Permissões de tabela (o que cada papel do Postgres alcança)
-- ---------------------------------------------------------------------------

revoke all on public.lojas, public.usuarios_loja, public.categorias_despesa, public.formas_pagamento
  from anon, authenticated;
revoke all on all tables in schema plataforma from public, anon, authenticated;

grant select on public.lojas to authenticated;
-- O dono edita só os dados das etapas. Estado e emissão fiscal mudam por função.
grant update (
  nome, tipo_documento, documento, cep, logradouro, numero, complemento, bairro, cidade, uf,
  telefone, logo_path, remetente_nome, email_resposta, etapa_concluida
) on public.lojas to authenticated;

grant select on public.usuarios_loja to authenticated;

grant select, insert, update, delete on public.categorias_despesa to authenticated;
grant select, insert, update, delete on public.formas_pagamento to authenticated;

grant select on plataforma.tenants to authenticated;
-- Convites: nunca o token_hash.
grant select (id, tenant_id, email, papel, convidado_por, expira_em, aceito_em, cancelado_em, novo_pedido_em, criado_em)
  on plataforma.convites to authenticated;
grant select on plataforma.auditoria to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table plataforma.tenants enable row level security;
alter table plataforma.admins_kynovia enable row level security;
alter table plataforma.configuracoes enable row level security;
alter table plataforma.convites enable row level security;
alter table plataforma.auditoria enable row level security;
alter table public.lojas enable row level security;
alter table public.usuarios_loja enable row level security;
alter table public.categorias_despesa enable row level security;
alter table public.formas_pagamento enable row level security;

-- tenants
create policy "tenant: membro lê o próprio" on plataforma.tenants
  for select to authenticated
  using (id = (select plataforma.tenant_atual()) or (select plataforma.eh_admin_kynovia()));

-- lojas
create policy "lojas: membro lê a própria" on public.lojas
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()));

create policy "lojas: dono edita" on public.lojas
  for update to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) = 'dono')
  with check (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) = 'dono');

-- usuarios_loja: a equipe se vê; escrita só por função (convite, troca de papel, remoção).
-- O próprio usuário também vê o vínculo dele, mesmo antes do token ter o tenant.
create policy "usuarios_loja: membro lê a equipe e o próprio vínculo" on public.usuarios_loja
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) or usuario_id = (select auth.uid()));

-- categorias_despesa e formas_pagamento: todos leem; dono e gerente editam.
create policy "categorias: membro lê" on public.categorias_despesa
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()));
create policy "categorias: dono e gerente inserem" on public.categorias_despesa
  for insert to authenticated
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "categorias: dono e gerente editam" on public.categorias_despesa
  for update to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'))
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "categorias: dono e gerente apagam" on public.categorias_despesa
  for delete to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

create policy "formas: membro lê" on public.formas_pagamento
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()));
create policy "formas: dono e gerente inserem" on public.formas_pagamento
  for insert to authenticated
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "formas: dono e gerente editam" on public.formas_pagamento
  for update to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'))
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "formas: dono e gerente apagam" on public.formas_pagamento
  for delete to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

-- convites: só o dono do tenant lê. Criação e mudança só por função.
create policy "convites: dono lê" on plataforma.convites
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) = 'dono');

-- auditoria: só a equipe Kynovia lê.
create policy "auditoria: admin Kynovia lê" on plataforma.auditoria
  for select to authenticated
  using ((select plataforma.eh_admin_kynovia()));

-- admins_kynovia e configuracoes: sem política para authenticated (nenhum acesso).

-- ---------------------------------------------------------------------------
-- Views de leitura para o app (schema exposto, mas respeitam a RLS de quem lê)
-- ---------------------------------------------------------------------------

create view public.convites_loja
with (security_invoker = true)
as
select
  c.id,
  c.email,
  c.papel,
  c.expira_em,
  c.aceito_em,
  c.cancelado_em,
  c.novo_pedido_em,
  c.criado_em,
  case
    when c.aceito_em is not null then 'aceito'
    when c.cancelado_em is not null then 'cancelado'
    when c.expira_em < now() then 'expirado'
    else 'pendente'
  end as estado
from plataforma.convites c;

revoke all on public.convites_loja from anon;
grant select on public.convites_loja to authenticated;
