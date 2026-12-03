-- M4: PDV. Caixa, clientes, vendas, pagamentos, fiado, kits e liberação por PIN.
--
-- Modelo:
--   public.clientes               -> cliente da loja (opcional na venda, obrigatório no fiado)
--   public.caixas                 -> sessão de caixa: abertura, fechamento e conferência
--   public.caixa_movimentos       -> sangria e suprimento
--   public.vendas(_itens, _pagamentos)
--   public.vendas_itens_custo     -> custo do item vendido (separado para o caixa não ler)
--   public.fiados(_recebimentos)  -> conta a receber do fiado
--   public.kits_componentes       -> variações que formam um kit
--   plataforma.pins               -> PIN de dono e gerente para liberar desconto (só hash)
--
-- Como no M3: o app só lê estas tabelas; toda escrita é por função do banco.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Ajustes em tabelas existentes
-- ---------------------------------------------------------------------------

-- Kit é um produto do catálogo com componentes.
alter table public.produtos drop constraint produtos_tipo_check;
alter table public.produtos add constraint produtos_tipo_check
  check (tipo in ('perfume', 'cosmetico', 'corpo', 'acessorio', 'outro', 'kit'));

-- Limite de desconto do caixa, em %. Só muda por configurar_pdv (dono).
alter table public.lojas add column limite_desconto numeric(5, 2) not null default 10
  check (limite_desconto between 0 and 100);

-- Taxa da maquininha por forma de pagamento, em %, para o DRE.
alter table public.formas_pagamento add column taxa numeric(5, 2) not null default 0
  check (taxa between 0 and 100);
-- A taxa só muda por configurar_pdv (dono); o resto segue como no M1.
revoke update on public.formas_pagamento from authenticated;
grant update (nome, tipo, ativa) on public.formas_pagamento to authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table plataforma.pins (
  usuario_id uuid not null references auth.users (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  pin_hash text not null,
  atualizado_em timestamptz not null default now(),
  primary key (tenant_id, usuario_id)
);
alter table plataforma.pins enable row level security;
revoke all on plataforma.pins from public, anon, authenticated;

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 120),
  telefone text check (telefone ~ '^[0-9]{10,11}$'),
  email text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  cpf text check (cpf ~ '^[0-9]{11}$'),
  aceita_email boolean not null default false,
  busca text not null default '',
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now()
);
create unique index clientes_telefone_unico on public.clientes (tenant_id, telefone) where telefone is not null;
create unique index clientes_cpf_unico on public.clientes (tenant_id, cpf) where cpf is not null;
create index clientes_loja on public.clientes (loja_id);
create index clientes_busca on public.clientes using gin (busca extensions.gin_trgm_ops);
create index clientes_criado_por on public.clientes (criado_por);

create table public.caixas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  estado text not null default 'aberto' check (estado in ('aberto', 'fechado')),
  fundo numeric(12, 2) not null check (fundo >= 0),
  aberto_por uuid references auth.users (id) on delete set null,
  aberto_em timestamptz not null default now(),
  fechado_por uuid references auth.users (id) on delete set null,
  fechado_em timestamptz,
  dinheiro_esperado numeric(12, 2),
  dinheiro_contado numeric(12, 2),
  diferenca numeric(12, 2),
  resumo jsonb
);
create unique index caixas_um_aberto on public.caixas (loja_id) where estado = 'aberto';
create index caixas_loja on public.caixas (loja_id, aberto_em desc);
create index caixas_tenant on public.caixas (tenant_id);
create index caixas_aberto_por on public.caixas (aberto_por);
create index caixas_fechado_por on public.caixas (fechado_por);

create table public.caixa_movimentos (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  caixa_id uuid not null references public.caixas (id) on delete cascade,
  tipo text not null check (tipo in ('sangria', 'suprimento')),
  valor numeric(12, 2) not null check (valor > 0),
  motivo text not null check (length(trim(motivo)) between 3 and 200),
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index caixa_movimentos_caixa on public.caixa_movimentos (caixa_id);
create index caixa_movimentos_tenant on public.caixa_movimentos (tenant_id);
create index caixa_movimentos_loja on public.caixa_movimentos (loja_id);
create index caixa_movimentos_quem on public.caixa_movimentos (quem);

create table public.kits_componentes (
  kit_variacao_id uuid not null references public.variacoes (id) on delete cascade,
  variacao_id uuid not null references public.variacoes (id) on delete restrict,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  quantidade int not null check (quantidade between 1 and 99),
  primary key (kit_variacao_id, variacao_id),
  check (kit_variacao_id <> variacao_id)
);
create index kits_componentes_variacao on public.kits_componentes (variacao_id);
create index kits_componentes_tenant on public.kits_componentes (tenant_id);
create index kits_componentes_loja on public.kits_componentes (loja_id);

create table public.vendas (
  id uuid primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  numero int not null,
  caixa_id uuid not null references public.caixas (id) on delete restrict,
  local_id uuid not null references public.locais_estoque (id) on delete restrict,
  cliente_id uuid references public.clientes (id) on delete restrict,
  vendedor_id uuid references auth.users (id) on delete set null,
  registrada_por uuid references auth.users (id) on delete set null,
  subtotal numeric(12, 2) not null,
  desconto_itens numeric(12, 2) not null default 0,
  desconto_venda numeric(12, 2) not null default 0,
  total numeric(12, 2) not null check (total > 0),
  troco numeric(12, 2) not null default 0 check (troco >= 0),
  desconto_liberado_por uuid references auth.users (id) on delete set null,
  aceita_email boolean not null default false,
  cpf_nota text check (cpf_nota ~ '^[0-9]{11}$'),
  estado text not null default 'concluida' check (estado in ('concluida', 'cancelada')),
  criada_em timestamptz not null default now(),
  cancelada_por uuid references auth.users (id) on delete set null,
  cancelada_em timestamptz,
  cancelada_caixa_id uuid references public.caixas (id) on delete restrict,
  motivo_cancelamento text check (length(motivo_cancelamento) <= 300),
  unique (loja_id, numero)
);
create index vendas_loja_data on public.vendas (loja_id, criada_em desc);
create index vendas_tenant on public.vendas (tenant_id);
create index vendas_caixa on public.vendas (caixa_id);
create index vendas_cancelada_caixa on public.vendas (cancelada_caixa_id);
create index vendas_local on public.vendas (local_id);
create index vendas_cliente on public.vendas (cliente_id);
create index vendas_vendedor on public.vendas (vendedor_id);
create index vendas_registrada_por on public.vendas (registrada_por);
create index vendas_liberado_por on public.vendas (desconto_liberado_por);
create index vendas_cancelada_por on public.vendas (cancelada_por);

create table public.vendas_itens (
  id bigint generated always as identity primary key,
  venda_id uuid not null references public.vendas (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  variacao_id uuid not null references public.variacoes (id) on delete restrict,
  kit boolean not null default false,
  descricao text not null,
  codigo text,
  quantidade int not null check (quantidade > 0),
  preco_unitario numeric(12, 2) not null check (preco_unitario >= 0),
  desconto numeric(12, 2) not null default 0 check (desconto >= 0),
  total numeric(12, 2) not null check (total >= 0),
  presente boolean not null default false
);
create index vendas_itens_venda on public.vendas_itens (venda_id);
create index vendas_itens_variacao on public.vendas_itens (variacao_id);
create index vendas_itens_tenant on public.vendas_itens (tenant_id);
create index vendas_itens_loja on public.vendas_itens (loja_id);

create table public.vendas_itens_custo (
  item_id bigint primary key references public.vendas_itens (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  custo_unitario numeric(12, 2)
);
create index vendas_itens_custo_tenant on public.vendas_itens_custo (tenant_id);
create index vendas_itens_custo_loja on public.vendas_itens_custo (loja_id);

create table public.vendas_pagamentos (
  id bigint generated always as identity primary key,
  venda_id uuid not null references public.vendas (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  forma_id uuid not null references public.formas_pagamento (id) on delete restrict,
  tipo text not null,
  valor numeric(12, 2) not null check (valor > 0),
  parcelas int not null default 1 check (parcelas between 1 and 12),
  taxa numeric(5, 2) not null default 0
);
create index vendas_pagamentos_venda on public.vendas_pagamentos (venda_id);
create index vendas_pagamentos_forma on public.vendas_pagamentos (forma_id);
create index vendas_pagamentos_tenant on public.vendas_pagamentos (tenant_id);
create index vendas_pagamentos_loja on public.vendas_pagamentos (loja_id);

create table public.fiados (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  venda_id uuid not null references public.vendas (id) on delete restrict,
  valor numeric(12, 2) not null check (valor > 0),
  recebido numeric(12, 2) not null default 0 check (recebido >= 0),
  vencimento date not null,
  estado text not null default 'aberto' check (estado in ('aberto', 'recebido', 'cancelado')),
  criado_em timestamptz not null default now(),
  check (recebido <= valor)
);
create index fiados_cliente on public.fiados (cliente_id, estado);
create index fiados_venda on public.fiados (venda_id);
create index fiados_tenant on public.fiados (tenant_id, estado, vencimento);
create index fiados_loja on public.fiados (loja_id);

create table public.fiados_recebimentos (
  id bigint generated always as identity primary key,
  fiado_id uuid not null references public.fiados (id) on delete restrict,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  caixa_id uuid not null references public.caixas (id) on delete restrict,
  forma_id uuid not null references public.formas_pagamento (id) on delete restrict,
  tipo text not null,
  valor numeric(12, 2) not null check (valor > 0),
  taxa numeric(5, 2) not null default 0,
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index fiados_recebimentos_fiado on public.fiados_recebimentos (fiado_id);
create index fiados_recebimentos_caixa on public.fiados_recebimentos (caixa_id);
create index fiados_recebimentos_forma on public.fiados_recebimentos (forma_id);
create index fiados_recebimentos_tenant on public.fiados_recebimentos (tenant_id);
create index fiados_recebimentos_loja on public.fiados_recebimentos (loja_id);
create index fiados_recebimentos_quem on public.fiados_recebimentos (quem);

-- ---------------------------------------------------------------------------
-- Permissões e RLS: só leitura pelo app
-- ---------------------------------------------------------------------------

revoke all on public.clientes, public.caixas, public.caixa_movimentos, public.kits_componentes,
  public.vendas, public.vendas_itens, public.vendas_itens_custo, public.vendas_pagamentos,
  public.fiados, public.fiados_recebimentos from anon, authenticated;
grant select on public.clientes, public.caixas, public.caixa_movimentos, public.kits_componentes,
  public.vendas, public.vendas_itens, public.vendas_itens_custo, public.vendas_pagamentos,
  public.fiados, public.fiados_recebimentos to authenticated;

alter table public.clientes enable row level security;
alter table public.caixas enable row level security;
alter table public.caixa_movimentos enable row level security;
alter table public.kits_componentes enable row level security;
alter table public.vendas enable row level security;
alter table public.vendas_itens enable row level security;
alter table public.vendas_itens_custo enable row level security;
alter table public.vendas_pagamentos enable row level security;
alter table public.fiados enable row level security;
alter table public.fiados_recebimentos enable row level security;

create policy "clientes: membro lê" on public.clientes
  for select to authenticated using (tenant_id = (select plataforma.tenant_atual()));

create policy "kits: membro lê" on public.kits_componentes
  for select to authenticated using (tenant_id = (select plataforma.tenant_atual()));

-- O caixa só vê o caixa aberto; dono e gerente veem o histórico e as diferenças.
create policy "caixas: membro lê" on public.caixas
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and ((select plataforma.papel_atual()) in ('dono', 'gerente') or estado = 'aberto')
  );

create policy "caixa_movimentos: membro lê" on public.caixa_movimentos
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and exists (select 1 from public.caixas c where c.id = caixa_id)
  );

-- O caixa só vê as vendas do caixa aberto.
create policy "vendas: membro lê" on public.vendas
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and exists (select 1 from public.caixas c where c.id = caixa_id)
  );

create policy "vendas_itens: segue a venda" on public.vendas_itens
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and exists (select 1 from public.vendas v where v.id = venda_id));

create policy "vendas_pagamentos: segue a venda" on public.vendas_pagamentos
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and exists (select 1 from public.vendas v where v.id = venda_id));

create policy "custo de venda: dono e gerente leem" on public.vendas_itens_custo
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

create policy "fiados: membro lê" on public.fiados
  for select to authenticated using (loja_id = (select plataforma.loja_atual()));

create policy "fiados_recebimentos: membro lê" on public.fiados_recebimentos
  for select to authenticated using (loja_id = (select plataforma.loja_atual()));

-- ---------------------------------------------------------------------------
-- Guardas: kit não tem estoque próprio e não troca de tipo
-- ---------------------------------------------------------------------------

create or replace function plataforma.kit_sem_estoque()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.variacoes v join public.produtos p on p.id = v.produto_id
    where v.id = new.variacao_id and p.tipo = 'kit'
  ) then
    raise exception 'Kit não tem estoque próprio. Lance os produtos que formam o kit.'
      using errcode = 'P0001', hint = 'kit_sem_estoque';
  end if;
  return new;
end;
$$;
create trigger movimentos_kit_sem_estoque before insert on public.movimentos
  for each row execute function plataforma.kit_sem_estoque();

create or replace function plataforma.kit_tipo_fixo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.tipo = 'kit') <> (new.tipo = 'kit') then
    raise exception 'Um kit não vira produto comum, nem o contrário. Cadastre um novo.'
      using errcode = 'P0001', hint = 'kit_tipo_fixo';
  end if;
  return new;
end;
$$;
create trigger produtos_kit_tipo_fixo before update of tipo on public.produtos
  for each row execute function plataforma.kit_tipo_fixo();

create or replace function plataforma.cliente_busca()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.busca := plataforma.sem_acento(concat_ws(' ', new.nome, new.telefone, new.cpf, new.email));
  return new;
end;
$$;
create trigger clientes_busca before insert or update on public.clientes
  for each row execute function plataforma.cliente_busca();

-- Leitor do M3 (entrada, contagem) ignora kits.
create or replace function plataforma.variacao_por_codigo(p_codigo text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select v.id
  from public.variacoes v
  join public.produtos p on p.id = v.produto_id
  where v.tenant_id = plataforma.tenant_atual()
    and v.ativo
    and p.tipo <> 'kit'
    and (v.ean = regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g') or lower(v.codigo) = lower(trim(coalesce(p_codigo, ''))))
  order by (v.ean = regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g')) desc nulls last
  limit 1
$$;
revoke all on function plataforma.variacao_por_codigo(text) from public, anon, authenticated;

-- Seletores do estoque (M3) também ignoram kits.
create or replace function public.buscar_variacoes(p_termo text, p_limite int default 10)
returns table (
  id uuid,
  produto text,
  marca text,
  variacao text,
  ean text,
  codigo text,
  custo numeric,
  saldo bigint,
  exato boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with termo as (
    select
      nullif(plataforma.sem_acento(trim(coalesce(p_termo, ''))), '') as texto,
      nullif(regexp_replace(coalesce(p_termo, ''), '\s', '', 'g'), '') as codigo
  )
  select
    v.id, p.nome, m.nome, v.nome, v.ean, v.codigo, vc.custo,
    (select coalesce(sum(s.quantidade), 0) from public.saldos s where s.variacao_id = v.id),
    (v.ean = t.codigo or lower(v.codigo) = lower(t.codigo)) as exato
  from public.variacoes v
  join public.produtos p on p.id = v.produto_id
  left join public.marcas m on m.id = p.marca_id
  left join public.variacoes_custo vc on vc.variacao_id = v.id
  cross join termo t
  where v.ativo and p.ativo and p.tipo <> 'kit' and t.texto is not null
    and (p.busca like '%' || t.texto || '%' or v.ean = t.codigo or lower(v.codigo) = lower(t.codigo))
  order by exato desc, coalesce(m.nome, ''), p.nome, v.volume nulls last
  limit least(greatest(coalesce(p_limite, 10), 1), 30)
$$;

-- Lista do estoque (M3) sem os kits, que não têm saldo próprio.
create or replace function public.buscar_estoque(
  p_termo text default null,
  p_marca uuid default null,
  p_tipo text default null,
  p_situacao text default 'todos',
  p_limite int default 50,
  p_inicio int default 0
)
returns table (
  variacao_id uuid,
  produto_id uuid,
  produto text,
  marca text,
  variacao text,
  ean text,
  codigo text,
  ativo boolean,
  minimo int,
  saldos jsonb,
  quantidade bigint,
  custo numeric,
  total bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with termo as (
    select
      nullif(plataforma.sem_acento(trim(coalesce(p_termo, ''))), '') as texto,
      nullif(regexp_replace(coalesce(p_termo, ''), '\s', '', 'g'), '') as codigo
  ),
  base as (
    select
      v.id as variacao_id, p.id as produto_id, p.nome as produto, m.nome as marca, v.nome as variacao,
      v.ean, v.codigo, v.ativo, v.volume, e.minimo, vc.custo,
      coalesce((select jsonb_object_agg(s.local_id, s.quantidade) from public.saldos s where s.variacao_id = v.id), '{}'::jsonb) as saldos,
      coalesce((select sum(s.quantidade) from public.saldos s where s.variacao_id = v.id), 0) as quantidade
    from public.variacoes v
    join public.produtos p on p.id = v.produto_id
    left join public.marcas m on m.id = p.marca_id
    left join public.variacoes_estoque e on e.variacao_id = v.id
    left join public.variacoes_custo vc on vc.variacao_id = v.id
    cross join termo t
    where p.tipo <> 'kit'
      and (p_marca is null or p.marca_id = p_marca)
      and (p_tipo is null or p.tipo = p_tipo)
      and (
        t.texto is null
        or p.busca like '%' || t.texto || '%'
        or v.ean = t.codigo
        or lower(v.codigo) = lower(t.codigo)
      )
  )
  select b.variacao_id, b.produto_id, b.produto, b.marca, b.variacao, b.ean, b.codigo, b.ativo, b.minimo,
    b.saldos, b.quantidade, b.custo, count(*) over ()
  from base b
  where case coalesce(p_situacao, 'todos')
    when 'com_saldo' then b.quantidade > 0
    when 'sem_saldo' then b.quantidade = 0
    when 'negativo' then b.quantidade < 0 or exists (select 1 from jsonb_each_text(b.saldos) j where j.value::int < 0)
    when 'abaixo_minimo' then b.minimo is not null and b.quantidade < b.minimo
    else b.ativo or b.quantidade <> 0
  end
  order by coalesce(b.marca, ''), b.produto, b.volume nulls last, b.variacao
  limit least(greatest(coalesce(p_limite, 50), 1), 200)
  offset greatest(coalesce(p_inicio, 0), 0)
$$;

-- Valor em reais para mensagens: R$ 1.234,56.
create or replace function plataforma.brl(p_valor numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'R$ ' || translate(to_char(coalesce(p_valor, 0), 'FM999,999,990.00'), ',.', '.,')
$$;

-- ---------------------------------------------------------------------------
-- PIN e configuração
-- ---------------------------------------------------------------------------

-- Dono ou gerente da loja com este PIN. Usado para liberar desconto e fiado.
create or replace function plataforma.dono_ou_gerente_pelo_pin(p_pin text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.usuario_id
  from plataforma.pins p
  join public.usuarios_loja u on u.usuario_id = p.usuario_id and u.tenant_id = p.tenant_id
  where p.tenant_id = plataforma.tenant_atual()
    and u.loja_id = plataforma.loja_atual()
    and u.estado = 'ativo'
    and u.papel in ('dono', 'gerente')
    and coalesce(p_pin, '') ~ '^[0-9]{4,6}$'
    and p.pin_hash = extensions.crypt(p_pin, p.pin_hash)
  limit 1
$$;
revoke all on function plataforma.dono_ou_gerente_pelo_pin(text) from public, anon, authenticated;

create or replace function public.definir_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente têm PIN de liberação.');
  if coalesce(p_pin, '') !~ '^[0-9]{4,6}$' then
    raise exception 'O PIN precisa ter de 4 a 6 números.' using errcode = 'P0001', hint = 'pin_invalido';
  end if;
  insert into plataforma.pins (usuario_id, tenant_id, pin_hash)
  values (auth.uid(), plataforma.tenant_atual(), extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (tenant_id, usuario_id) do update set pin_hash = excluded.pin_hash, atualizado_em = now();
end;
$$;

create or replace function public.tenho_pin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from plataforma.pins p where p.tenant_id = plataforma.tenant_atual() and p.usuario_id = auth.uid())
$$;

-- p: {limite_desconto, taxas: [{id, taxa}]}. Só o dono.
create or replace function public.configurar_pdv(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite numeric := plataforma.ler_numero(p ->> 'limite_desconto');
  v_taxa jsonb;
  v_valor numeric;
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono configura o PDV.');
  if v_limite is null or v_limite < 0 or v_limite > 100 then
    raise exception 'O limite de desconto vai de 0 a 100%%.' using errcode = 'P0001', hint = 'limite_invalido';
  end if;
  update public.lojas set limite_desconto = round(v_limite, 2) where id = plataforma.loja_atual();
  for v_taxa in select * from jsonb_array_elements(coalesce(p -> 'taxas', '[]'::jsonb)) loop
    v_valor := coalesce(plataforma.ler_numero(v_taxa ->> 'taxa'), 0);
    if v_valor < 0 or v_valor > 100 then
      raise exception 'A taxa vai de 0 a 100%%.' using errcode = 'P0001', hint = 'taxa_invalida', detail = v_taxa ->> 'id';
    end if;
    update public.formas_pagamento set taxa = round(v_valor, 2)
    where id = (v_taxa ->> 'id')::uuid and loja_id = plataforma.loja_atual();
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------

-- p: {id?, nome, telefone, email, cpf, aceita_email}. Qualquer papel.
create or replace function public.salvar_cliente(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_nome text := trim(coalesce(p ->> 'nome', ''));
  v_telefone text := nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), '');
  v_email text := nullif(lower(trim(coalesce(p ->> 'email', ''))), '');
  v_cpf text := nullif(regexp_replace(coalesce(p ->> 'cpf', ''), '\D', '', 'g'), '');
  v_outro uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para cadastrar cliente.');
  if length(v_nome) not between 2 and 120 then
    raise exception 'Informe o nome do cliente.' using errcode = 'P0001', hint = 'nome_invalido';
  end if;
  if v_telefone is not null and v_telefone !~ '^[0-9]{10,11}$' then
    raise exception 'Telefone com DDD, 10 ou 11 números.' using errcode = 'P0001', hint = 'telefone_invalido';
  end if;
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'E-mail inválido.' using errcode = 'P0001', hint = 'email_invalido';
  end if;
  if v_cpf is not null and v_cpf !~ '^[0-9]{11}$' then
    raise exception 'CPF com 11 números.' using errcode = 'P0001', hint = 'cpf_invalido';
  end if;
  select c.id into v_outro from public.clientes c
  where c.tenant_id = plataforma.tenant_atual() and c.telefone = v_telefone and c.id is distinct from v_id;
  if v_outro is not null then
    raise exception 'Já existe um cliente com este telefone.' using errcode = 'P0001', hint = 'telefone_duplicado', detail = v_outro::text;
  end if;
  select c.id into v_outro from public.clientes c
  where c.tenant_id = plataforma.tenant_atual() and c.cpf = v_cpf and c.id is distinct from v_id;
  if v_outro is not null then
    raise exception 'Já existe um cliente com este CPF.' using errcode = 'P0001', hint = 'cpf_duplicado', detail = v_outro::text;
  end if;

  if v_id is null then
    insert into public.clientes (tenant_id, loja_id, nome, telefone, email, cpf, aceita_email, criado_por)
    values (plataforma.tenant_atual(), plataforma.loja_atual(), v_nome, v_telefone, v_email, v_cpf,
      coalesce((p ->> 'aceita_email')::boolean, false) and v_email is not null, auth.uid())
    returning id into v_id;
  else
    update public.clientes set nome = v_nome, telefone = v_telefone, email = v_email, cpf = v_cpf,
      aceita_email = coalesce((p ->> 'aceita_email')::boolean, false) and v_email is not null
    where id = v_id and tenant_id = plataforma.tenant_atual();
    if not found then
      raise exception 'Cliente não encontrado.' using errcode = 'P0001', hint = 'cliente_invalido';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.buscar_clientes(p_termo text, p_limite int default 10)
returns table (
  id uuid,
  nome text,
  telefone text,
  email text,
  cpf text,
  aceita_email boolean,
  fiado_aberto numeric,
  fiado_vencido boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (
    select
      nullif(plataforma.sem_acento(trim(coalesce(p_termo, ''))), '') as texto,
      nullif(regexp_replace(coalesce(p_termo, ''), '\D', '', 'g'), '') as digitos
  )
  select c.id, c.nome, c.telefone, c.email, c.cpf, c.aceita_email,
    coalesce((select sum(f.valor - f.recebido) from public.fiados f where f.cliente_id = c.id and f.estado = 'aberto'), 0),
    exists (
      select 1 from public.fiados f
      where f.cliente_id = c.id and f.estado = 'aberto' and f.vencimento < (now() at time zone 'America/Sao_Paulo')::date
    )
  from public.clientes c, t
  where t.texto is null
    or c.busca like '%' || t.texto || '%'
    or (t.digitos is not null and length(t.digitos) >= 4 and (c.telefone like '%' || t.digitos || '%' or c.cpf = t.digitos))
  order by c.nome
  limit least(greatest(coalesce(p_limite, 10), 1), 100)
$$;

-- ---------------------------------------------------------------------------
-- Caixa
-- ---------------------------------------------------------------------------

create or replace function plataforma.caixa_aberto()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.caixas c where c.loja_id = plataforma.loja_atual() and c.estado = 'aberto'
$$;
revoke all on function plataforma.caixa_aberto() from public, anon, authenticated;

-- Esperado de um caixa por forma de pagamento.
-- Vendas do caixa entram; vendas canceladas com estorno neste caixa saem;
-- recebimentos de fiado entram; no dinheiro, também fundo, suprimento, sangria e troco.
create or replace function plataforma.esperado_caixa(p_caixa uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with c as (select * from public.caixas where id = p_caixa),
  lancamentos as (
    select vp.forma_id, vp.valor from public.vendas_pagamentos vp
      join public.vendas v on v.id = vp.venda_id where v.caixa_id = p_caixa
    union all
    select vp.forma_id, -vp.valor from public.vendas_pagamentos vp
      join public.vendas v on v.id = vp.venda_id where v.cancelada_caixa_id = p_caixa
    union all
    select fr.forma_id, fr.valor from public.fiados_recebimentos fr where fr.caixa_id = p_caixa
  ),
  troco as (
    select coalesce(sum(v.troco), 0) as v from public.vendas v where v.caixa_id = p_caixa
  ),
  troco_estornado as (
    select coalesce(sum(v.troco), 0) as v from public.vendas v where v.cancelada_caixa_id = p_caixa
  ),
  movimentos as (
    select
      coalesce(sum(case when m.tipo = 'suprimento' then m.valor else 0 end), 0) as suprimento,
      coalesce(sum(case when m.tipo = 'sangria' then m.valor else 0 end), 0) as sangria
    from public.caixa_movimentos m where m.caixa_id = p_caixa
  ),
  por_forma as (
    select f.id, f.nome, f.tipo, coalesce(sum(l.valor), 0) as valor
    from public.formas_pagamento f
    join c on f.loja_id = c.loja_id
    left join lancamentos l on l.forma_id = f.id
    group by f.id, f.nome, f.tipo
  )
  select jsonb_build_object(
    'fundo', (select fundo from c),
    'suprimento', (select suprimento from movimentos),
    'sangria', (select sangria from movimentos),
    'troco', (select v from troco) - (select v from troco_estornado),
    'formas', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'tipo', tipo, 'valor', valor) order by nome)
      from por_forma where valor <> 0 or tipo = 'dinheiro'
    ), '[]'::jsonb),
    'dinheiro', (select fundo from c) + (select suprimento from movimentos) - (select sangria from movimentos)
      - ((select v from troco) - (select v from troco_estornado))
      + coalesce((select sum(valor) from por_forma where tipo = 'dinheiro'), 0)
  )
$$;
revoke all on function plataforma.esperado_caixa(uuid) from public, anon, authenticated;

create or replace function public.abrir_caixa(p_fundo numeric)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para abrir o caixa.');
  if p_fundo is null or p_fundo < 0 then
    raise exception 'Informe o fundo de troco, zero ou mais.' using errcode = 'P0001', hint = 'fundo_invalido';
  end if;
  if plataforma.caixa_aberto() is not null then
    raise exception 'O caixa já está aberto.' using errcode = 'P0001', hint = 'caixa_aberto';
  end if;
  insert into public.caixas (tenant_id, loja_id, fundo, aberto_por)
  values (plataforma.tenant_atual(), plataforma.loja_atual(), round(p_fundo, 2), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.movimentar_caixa(p_tipo text, p_valor numeric, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caixa uuid;
  v_dinheiro numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para mexer no caixa.');
  v_caixa := plataforma.caixa_aberto();
  if v_caixa is null then
    raise exception 'Abra o caixa primeiro.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  if p_tipo not in ('sangria', 'suprimento') then
    raise exception 'Tipo inválido.' using errcode = 'P0001', hint = 'tipo_invalido';
  end if;
  if p_valor is null or p_valor <= 0 then
    raise exception 'Informe um valor maior que zero.' using errcode = 'P0001', hint = 'valor_invalido';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  if p_tipo = 'sangria' then
    v_dinheiro := (plataforma.esperado_caixa(v_caixa) ->> 'dinheiro')::numeric;
    if p_valor > v_dinheiro then
      raise exception 'A sangria passa do dinheiro no caixa (%).', plataforma.brl(v_dinheiro)
        using errcode = 'P0001', hint = 'sangria_maior';
    end if;
  end if;
  insert into public.caixa_movimentos (tenant_id, loja_id, caixa_id, tipo, valor, motivo, quem)
  values (plataforma.tenant_atual(), plataforma.loja_atual(), v_caixa, p_tipo, round(p_valor, 2), trim(p_motivo), auth.uid());
end;
$$;

-- Resumo do caixa aberto (qualquer papel) ou de um caixa anterior (dono e gerente).
create or replace function public.resumo_caixa(p_caixa uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caixa uuid := coalesce(p_caixa, plataforma.caixa_aberto());
  v_c public.caixas;
  v_vendas int;
  v_total numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver o caixa.');
  select * into v_c from public.caixas c where c.id = v_caixa and c.loja_id = plataforma.loja_atual();
  if v_c.id is null then
    return null;
  end if;
  if v_c.estado <> 'aberto' and plataforma.papel_atual() = 'caixa' then
    raise exception 'Só dono e gerente veem caixas anteriores.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  select count(*), coalesce(sum(v.total), 0) into v_vendas, v_total
  from public.vendas v where v.caixa_id = v_caixa and v.estado = 'concluida';
  return plataforma.esperado_caixa(v_caixa) || jsonb_build_object(
    'id', v_c.id, 'estado', v_c.estado, 'aberto_em', v_c.aberto_em, 'aberto_por', v_c.aberto_por,
    'vendas', v_vendas, 'total_vendas', v_total
  );
end;
$$;

-- Fecha o caixa aberto com o dinheiro contado. Devolve esperado, contado e diferença.
create or replace function public.fechar_caixa(p_contado numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caixa uuid;
  v_resumo jsonb;
  v_esperado numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para fechar o caixa.');
  if p_contado is null or p_contado < 0 then
    raise exception 'Informe o dinheiro contado, zero ou mais.' using errcode = 'P0001', hint = 'contado_invalido';
  end if;
  select c.id into v_caixa from public.caixas c
  where c.loja_id = plataforma.loja_atual() and c.estado = 'aberto' for update;
  if v_caixa is null then
    raise exception 'Não há caixa aberto.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  v_resumo := plataforma.esperado_caixa(v_caixa);
  v_esperado := (v_resumo ->> 'dinheiro')::numeric;
  update public.caixas set
    estado = 'fechado', fechado_por = auth.uid(), fechado_em = now(),
    dinheiro_esperado = v_esperado, dinheiro_contado = round(p_contado, 2),
    diferenca = round(p_contado, 2) - v_esperado, resumo = v_resumo
  where id = v_caixa;
  return jsonb_build_object('esperado', v_esperado, 'contado', round(p_contado, 2), 'diferenca', round(p_contado, 2) - v_esperado);
end;
$$;

-- ---------------------------------------------------------------------------
-- Kits
-- ---------------------------------------------------------------------------

-- p: {id, novo, nome, preco_venda, ean, codigo, ativo, componentes: [{variacao_id, quantidade}]}.
-- Usa salvar_produto (M2) para o produto e a variação única, e grava os componentes.
create or replace function public.salvar_kit(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_kit uuid;
  v_comp jsonb;
  v_indice int;
  v_qtd int;
  v_var uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente cadastram kits.');
  if jsonb_array_length(coalesce(p -> 'componentes', '[]'::jsonb)) = 0 then
    raise exception 'Adicione os produtos que formam o kit.' using errcode = 'P0001', hint = 'sem_componentes';
  end if;
  if exists (select 1 from public.produtos x where x.id = nullif(p ->> 'id', '')::uuid and x.tipo <> 'kit') then
    raise exception 'Este produto não é um kit.' using errcode = 'P0001', hint = 'nao_e_kit';
  end if;

  v_id := public.salvar_produto(jsonb_build_object(
    'id', p ->> 'id', 'novo', coalesce((p ->> 'novo')::boolean, false), 'nome', p ->> 'nome', 'tipo', 'kit',
    'ativo', coalesce((p ->> 'ativo')::boolean, true), 'foto_path', p ->> 'foto_path',
    'variacoes', jsonb_build_array(jsonb_build_object(
      'id', (select v.id from public.variacoes v where v.produto_id = nullif(p ->> 'id', '')::uuid limit 1),
      'unidade', 'un', 'ean', p ->> 'ean', 'codigo', p ->> 'codigo', 'preco_venda', p ->> 'preco_venda',
      'ativo', coalesce((p ->> 'ativo')::boolean, true)
    ))
  ));
  select v.id into v_kit from public.variacoes v where v.produto_id = v_id;

  delete from public.kits_componentes where kit_variacao_id = v_kit;
  for v_comp, v_indice in select e.value, e.ordinality - 1 from jsonb_array_elements(p -> 'componentes') with ordinality e loop
    v_var := nullif(v_comp ->> 'variacao_id', '')::uuid;
    v_qtd := case when (v_comp ->> 'quantidade') ~ '^\s*[0-9]{1,2}\s*$' then (v_comp ->> 'quantidade')::int end;
    if not exists (
      select 1 from public.variacoes v join public.produtos x on x.id = v.produto_id
      where v.id = v_var and v.tenant_id = plataforma.tenant_atual() and v.ativo and x.tipo <> 'kit'
    ) then
      raise exception 'Produto do kit inválido ou inativo.' using errcode = 'P0001', hint = 'componente_invalido', detail = v_indice::text;
    end if;
    if v_qtd is null or v_qtd < 1 then
      raise exception 'Quantidade inválida.' using errcode = 'P0001', hint = 'quantidade_invalida', detail = v_indice::text;
    end if;
    insert into public.kits_componentes (kit_variacao_id, variacao_id, tenant_id, loja_id, quantidade)
    values (v_kit, v_var, plataforma.tenant_atual(), plataforma.loja_atual(), v_qtd)
    on conflict (kit_variacao_id, variacao_id) do update set quantidade = public.kits_componentes.quantidade + excluded.quantidade;
  end loop;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Venda
-- ---------------------------------------------------------------------------

-- Itens para o PDV: variações e kits ativos, com preço e saldo no local que vende.
create or replace function public.buscar_itens_venda(p_termo text, p_limite int default 10)
returns table (
  id uuid,
  produto text,
  marca text,
  variacao text,
  ean text,
  codigo text,
  preco numeric,
  kit boolean,
  saldo bigint,
  saldo_outros bigint,
  exato boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with termo as (
    select
      nullif(plataforma.sem_acento(trim(coalesce(p_termo, ''))), '') as texto,
      nullif(regexp_replace(coalesce(p_termo, ''), '\s', '', 'g'), '') as codigo
  ),
  local_venda as (
    select l.id from public.locais_estoque l where l.loja_id = plataforma.loja_atual() and l.vende
  )
  select
    v.id, p.nome, m.nome, v.nome, v.ean, v.codigo, v.preco_venda, p.tipo = 'kit',
    case when p.tipo = 'kit' then (
      select coalesce(min(coalesce(s.quantidade, 0) / k.quantidade), 0)
      from public.kits_componentes k
      left join public.saldos s on s.variacao_id = k.variacao_id and s.local_id = (select id from local_venda)
      where k.kit_variacao_id = v.id
    ) else (
      select coalesce(sum(s.quantidade), 0) from public.saldos s
      where s.variacao_id = v.id and s.local_id = (select id from local_venda)
    ) end,
    case when p.tipo = 'kit' then 0 else (
      select coalesce(sum(s.quantidade), 0) from public.saldos s
      where s.variacao_id = v.id and s.local_id <> (select id from local_venda)
    ) end,
    (v.ean = t.codigo or lower(v.codigo) = lower(t.codigo)) as exato
  from public.variacoes v
  join public.produtos p on p.id = v.produto_id
  left join public.marcas m on m.id = p.marca_id
  cross join termo t
  where v.ativo and p.ativo and v.preco_venda is not null and t.texto is not null
    and (p.busca like '%' || t.texto || '%' or v.ean = t.codigo or lower(v.codigo) = lower(t.codigo))
  order by exato desc, coalesce(m.nome, ''), p.nome, v.volume nulls last
  limit least(greatest(coalesce(p_limite, 10), 1), 30)
$$;

-- Grava a venda inteira de uma vez: itens, pagamentos, baixa de estoque e fiado.
-- p: {id, cliente_id, vendedor_id, cpf_nota, aceita_email, desconto_venda, pin,
--     itens: [{variacao_id, quantidade, desconto, presente}],
--     pagamentos: [{forma_id, valor, parcelas, vencimento}]}
-- Reenvio com o mesmo id devolve a venda já gravada, sem duplicar.
create or replace function public.finalizar_venda(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_loja uuid := plataforma.loja_atual();
  v_papel text := plataforma.papel_atual();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_existente public.vendas;
  v_caixa uuid;
  v_local uuid;
  v_limite numeric;
  v_vendedor uuid;
  v_cliente public.clientes;
  v_item jsonb;
  v_pag jsonb;
  v_indice int;
  v_var record;
  v_qtd int;
  v_desc numeric;
  v_itens jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_desc_itens numeric := 0;
  v_desc_venda numeric;
  v_total numeric;
  v_pago numeric := 0;
  v_dinheiro numeric := 0;
  v_fiado numeric := 0;
  v_vencimento date;
  v_troco numeric;
  v_liberou uuid;
  v_precisa_liberar boolean := false;
  v_motivo_liberar text;
  v_forma record;
  v_numero bigint;
  v_item_id bigint;
  v_comp record;
  v_saldo int;
  v_custo numeric;
  v_sem_custo boolean;
  v_avisos jsonb := '[]'::jsonb;
  v_parcelas int;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  if v_id is null then
    raise exception 'Venda sem identificador. Recarregue a página.' using errcode = 'P0001', hint = 'sem_id';
  end if;
  select * into v_existente from public.vendas v where v.id = v_id;
  if v_existente.id is not null then
    if v_existente.loja_id <> v_loja then
      raise exception 'Venda inválida.' using errcode = 'P0001', hint = 'venda_invalida';
    end if;
    return jsonb_build_object('id', v_existente.id, 'numero', v_existente.numero, 'total', v_existente.total,
      'troco', v_existente.troco, 'avisos', '[]'::jsonb, 'repetida', true);
  end if;

  select c.id into v_caixa from public.caixas c where c.loja_id = v_loja and c.estado = 'aberto' for share;
  if v_caixa is null then
    raise exception 'Abra o caixa para vender.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  select l.id into v_local from public.locais_estoque l where l.loja_id = v_loja and l.vende;
  select lj.limite_desconto into v_limite from public.lojas lj where lj.id = v_loja;

  -- Vendedor: quem está no caixa ou outro membro ativo da loja.
  v_vendedor := coalesce(nullif(p ->> 'vendedor_id', '')::uuid, auth.uid());
  if not exists (
    select 1 from public.usuarios_loja u where u.usuario_id = v_vendedor and u.loja_id = v_loja and u.estado = 'ativo'
  ) then
    raise exception 'Vendedor inválido.' using errcode = 'P0001', hint = 'vendedor_invalido';
  end if;

  if nullif(p ->> 'cliente_id', '') is not null then
    select * into v_cliente from public.clientes c where c.id = (p ->> 'cliente_id')::uuid and c.tenant_id = v_tenant;
    if v_cliente.id is null then
      raise exception 'Cliente não encontrado.' using errcode = 'P0001', hint = 'cliente_invalido';
    end if;
  end if;

  -- Itens: preço sempre do cadastro.
  if jsonb_array_length(coalesce(p -> 'itens', '[]'::jsonb)) = 0 then
    raise exception 'Adicione pelo menos um item.' using errcode = 'P0001', hint = 'sem_itens';
  end if;
  for v_item, v_indice in select e.value, e.ordinality - 1 from jsonb_array_elements(p -> 'itens') with ordinality e loop
    select v.id, v.preco_venda, v.codigo, p2.tipo = 'kit' as kit,
      concat_ws(' · ', m.nome, p2.nome, v.nome) as descricao
    into v_var
    from public.variacoes v
    join public.produtos p2 on p2.id = v.produto_id
    left join public.marcas m on m.id = p2.marca_id
    where v.id = nullif(v_item ->> 'variacao_id', '')::uuid and v.tenant_id = v_tenant and v.ativo and p2.ativo;
    if v_var.id is null or v_var.preco_venda is null then
      raise exception 'Produto inativo ou sem preço.' using errcode = 'P0001', hint = 'item_invalido', detail = v_indice::text;
    end if;
    v_qtd := case when (v_item ->> 'quantidade') ~ '^\s*[0-9]{1,4}\s*$' then (v_item ->> 'quantidade')::int end;
    if v_qtd is null or v_qtd < 1 then
      raise exception 'Quantidade inválida.' using errcode = 'P0001', hint = 'quantidade_invalida', detail = v_indice::text;
    end if;
    v_desc := coalesce(plataforma.ler_numero(v_item ->> 'desconto'), 0);
    if v_desc < 0 or v_desc > v_qtd * v_var.preco_venda then
      raise exception 'Desconto do item inválido.' using errcode = 'P0001', hint = 'desconto_invalido', detail = v_indice::text;
    end if;
    v_itens := v_itens || jsonb_build_object(
      'variacao_id', v_var.id, 'kit', v_var.kit, 'descricao', v_var.descricao, 'codigo', v_var.codigo,
      'quantidade', v_qtd, 'preco', v_var.preco_venda, 'desconto', round(v_desc, 2),
      'presente', coalesce((v_item ->> 'presente')::boolean, false)
    );
    v_subtotal := v_subtotal + v_qtd * v_var.preco_venda;
    v_desc_itens := v_desc_itens + round(v_desc, 2);
  end loop;

  v_desc_venda := round(coalesce(plataforma.ler_numero(p ->> 'desconto_venda'), 0), 2);
  if v_desc_venda < 0 or v_desc_venda > v_subtotal - v_desc_itens then
    raise exception 'Desconto da venda inválido.' using errcode = 'P0001', hint = 'desconto_invalido';
  end if;
  v_total := v_subtotal - v_desc_itens - v_desc_venda;
  if v_total <= 0 then
    raise exception 'O total da venda precisa ser maior que zero.' using errcode = 'P0001', hint = 'total_invalido';
  end if;

  -- Desconto acima do limite: o caixa precisa da liberação de dono ou gerente.
  if (v_desc_itens + v_desc_venda) > round(v_subtotal * v_limite / 100, 2) then
    v_precisa_liberar := true;
    v_motivo_liberar := format('Desconto acima de %s%%. Peça a liberação de dono ou gerente.', trim_scale(v_limite));
  end if;

  -- Pagamentos.
  if jsonb_array_length(coalesce(p -> 'pagamentos', '[]'::jsonb)) = 0 then
    raise exception 'Informe o pagamento.' using errcode = 'P0001', hint = 'sem_pagamento';
  end if;
  for v_pag in select * from jsonb_array_elements(p -> 'pagamentos') loop
    select f.id, f.tipo into v_forma from public.formas_pagamento f
    where f.id = nullif(v_pag ->> 'forma_id', '')::uuid and f.loja_id = v_loja and f.ativa;
    if v_forma.id is null then
      raise exception 'Forma de pagamento inválida ou desligada.' using errcode = 'P0001', hint = 'forma_invalida';
    end if;
    if coalesce(plataforma.ler_numero(v_pag ->> 'valor'), 0) <= 0 then
      raise exception 'Valor de pagamento inválido.' using errcode = 'P0001', hint = 'valor_invalido';
    end if;
    v_pago := v_pago + round(plataforma.ler_numero(v_pag ->> 'valor'), 2);
    if v_forma.tipo = 'dinheiro' then
      v_dinheiro := v_dinheiro + round(plataforma.ler_numero(v_pag ->> 'valor'), 2);
    elsif v_forma.tipo = 'fiado' then
      v_fiado := v_fiado + round(plataforma.ler_numero(v_pag ->> 'valor'), 2);
      v_vencimento := coalesce(nullif(v_pag ->> 'vencimento', '')::date, (now() at time zone 'America/Sao_Paulo')::date + 30);
    end if;
  end loop;
  if v_pago < v_total then
    raise exception 'Falta receber %.', plataforma.brl(v_total - v_pago) using errcode = 'P0001', hint = 'pagamento_menor';
  end if;
  v_troco := v_pago - v_total;
  if v_troco > v_dinheiro then
    raise exception 'O troco só sai do dinheiro. Confira os valores.' using errcode = 'P0001', hint = 'troco_invalido';
  end if;

  if v_fiado > 0 then
    if v_cliente.id is null or v_cliente.telefone is null then
      raise exception 'Fiado precisa de cliente com telefone.' using errcode = 'P0001', hint = 'fiado_sem_cliente';
    end if;
    if v_vencimento < (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'O vencimento do fiado não pode ser no passado.' using errcode = 'P0001', hint = 'vencimento_invalido';
    end if;
    if exists (
      select 1 from public.fiados f
      where f.cliente_id = v_cliente.id and f.estado = 'aberto' and f.vencimento < (now() at time zone 'America/Sao_Paulo')::date
    ) then
      v_precisa_liberar := true;
      v_motivo_liberar := coalesce(v_motivo_liberar || ' ', '') || 'Cliente com fiado vencido: peça a liberação de dono ou gerente.';
    end if;
  end if;

  if v_precisa_liberar then
    if v_papel in ('dono', 'gerente') then
      v_liberou := auth.uid();
    else
      if nullif(p ->> 'pin', '') is null then
        raise exception '%', v_motivo_liberar using errcode = 'P0001', hint = 'liberacao_necessaria';
      end if;
      v_liberou := plataforma.dono_ou_gerente_pelo_pin(p ->> 'pin');
      if v_liberou is null then
        raise exception 'PIN inválido.' using errcode = 'P0001', hint = 'pin_invalido';
      end if;
    end if;
  end if;

  -- Número sequencial por loja.
  insert into plataforma.contadores as c (tenant_id, nome, valor)
  values (v_tenant, 'venda', 1)
  on conflict (tenant_id, nome) do update set valor = c.valor + 1
  returning valor into v_numero;

  insert into public.vendas (
    id, tenant_id, loja_id, numero, caixa_id, local_id, cliente_id, vendedor_id, registrada_por,
    subtotal, desconto_itens, desconto_venda, total, troco, desconto_liberado_por, aceita_email, cpf_nota
  ) values (
    v_id, v_tenant, v_loja, v_numero, v_caixa, v_local, v_cliente.id, v_vendedor, auth.uid(),
    v_subtotal, v_desc_itens, v_desc_venda, v_total, v_troco,
    case when (v_desc_itens + v_desc_venda) > 0 then coalesce(v_liberou, auth.uid()) end,
    coalesce((p ->> 'aceita_email')::boolean, false) and v_cliente.email is not null,
    nullif(regexp_replace(coalesce(p ->> 'cpf_nota', ''), '\D', '', 'g'), '')
  );

  -- Itens e estoque. Kit baixa cada componente; custo do kit é a soma.
  for v_item in select * from jsonb_array_elements(v_itens) loop
    v_qtd := (v_item ->> 'quantidade')::int;
    insert into public.vendas_itens (venda_id, tenant_id, loja_id, variacao_id, kit, descricao, codigo,
      quantidade, preco_unitario, desconto, total, presente)
    values (v_id, v_tenant, v_loja, (v_item ->> 'variacao_id')::uuid, (v_item ->> 'kit')::boolean,
      v_item ->> 'descricao', v_item ->> 'codigo', v_qtd, (v_item ->> 'preco')::numeric,
      (v_item ->> 'desconto')::numeric, v_qtd * (v_item ->> 'preco')::numeric - (v_item ->> 'desconto')::numeric,
      (v_item ->> 'presente')::boolean)
    returning id into v_item_id;

    v_custo := 0;
    v_sem_custo := false;
    for v_comp in
      select k.variacao_id, k.quantidade from public.kits_componentes k
      where (v_item ->> 'kit')::boolean and k.kit_variacao_id = (v_item ->> 'variacao_id')::uuid
      union all
      select (v_item ->> 'variacao_id')::uuid, 1 where not (v_item ->> 'kit')::boolean
    loop
      v_saldo := plataforma.movimentar(v_comp.variacao_id, v_local, 'venda', -(v_qtd * v_comp.quantidade),
        'venda', v_id, null, true);
      if v_saldo < 0 then
        v_avisos := v_avisos || to_jsonb(plataforma.descrever_variacao(v_comp.variacao_id) || ': saldo ' || v_saldo);
      end if;
      if (select c.custo from public.variacoes_custo c where c.variacao_id = v_comp.variacao_id) is null then
        v_sem_custo := true;
      else
        v_custo := v_custo + v_comp.quantidade * (select c.custo from public.variacoes_custo c where c.variacao_id = v_comp.variacao_id);
      end if;
    end loop;
    insert into public.vendas_itens_custo (item_id, tenant_id, loja_id, custo_unitario)
    values (v_item_id, v_tenant, v_loja, case when v_sem_custo then null else v_custo end);
  end loop;

  -- Pagamentos, com a taxa da forma no momento.
  for v_pag in select * from jsonb_array_elements(p -> 'pagamentos') loop
    select f.id, f.tipo, f.taxa into v_forma from public.formas_pagamento f where f.id = (v_pag ->> 'forma_id')::uuid;
    v_parcelas := case when v_forma.tipo = 'credito' and (v_pag ->> 'parcelas') ~ '^\s*[0-9]{1,2}\s*$'
      then least(greatest((v_pag ->> 'parcelas')::int, 1), 12) else 1 end;
    insert into public.vendas_pagamentos (venda_id, tenant_id, loja_id, forma_id, tipo, valor, parcelas, taxa)
    values (v_id, v_tenant, v_loja, v_forma.id, v_forma.tipo, round(plataforma.ler_numero(v_pag ->> 'valor'), 2), v_parcelas, v_forma.taxa);
  end loop;

  if v_fiado > 0 then
    insert into public.fiados (tenant_id, loja_id, cliente_id, venda_id, valor, vencimento)
    values (v_tenant, v_loja, v_cliente.id, v_id, v_fiado, v_vencimento);
  end if;

  return jsonb_build_object('id', v_id, 'numero', v_numero, 'total', v_total, 'troco', v_troco, 'avisos', v_avisos);
end;
$$;

-- Cancela no mesmo dia, com motivo. Devolve o estoque e estorna no caixa aberto.
create or replace function public.cancelar_venda(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venda public.vendas;
  v_caixa uuid;
  v_item record;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente cancelam venda.');
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo do cancelamento.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  select * into v_venda from public.vendas v where v.id = p_id and v.loja_id = plataforma.loja_atual() for update;
  if v_venda.id is null then
    raise exception 'Venda não encontrada.' using errcode = 'P0001', hint = 'venda_invalida';
  end if;
  if v_venda.estado <> 'concluida' then
    raise exception 'Esta venda já foi cancelada.' using errcode = 'P0001', hint = 'venda_cancelada';
  end if;
  if (v_venda.criada_em at time zone 'America/Sao_Paulo')::date <> (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Venda de outro dia não é cancelada. Faça uma troca ou devolução.' using errcode = 'P0001', hint = 'outro_dia';
  end if;
  v_caixa := plataforma.caixa_aberto();
  if v_caixa is null then
    raise exception 'Abra o caixa para registrar o estorno.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  if exists (select 1 from public.fiados f where f.venda_id = p_id and f.recebido > 0) then
    raise exception 'O fiado desta venda já teve recebimento. Faça uma devolução.' using errcode = 'P0001', hint = 'fiado_recebido';
  end if;
  update public.fiados set estado = 'cancelado' where venda_id = p_id;

  for v_item in
    select k.variacao_id, i.quantidade * k.quantidade as qtd
    from public.vendas_itens i join public.kits_componentes k on k.kit_variacao_id = i.variacao_id
    where i.venda_id = p_id and i.kit
    union all
    select i.variacao_id, i.quantidade from public.vendas_itens i where i.venda_id = p_id and not i.kit
  loop
    perform plataforma.movimentar(v_item.variacao_id, v_venda.local_id, 'devolucao', v_item.qtd, 'venda', p_id,
      'Cancelamento da venda ' || v_venda.numero, true);
  end loop;

  update public.vendas set estado = 'cancelada', cancelada_por = auth.uid(), cancelada_em = now(),
    cancelada_caixa_id = v_caixa, motivo_cancelamento = left(trim(p_motivo), 300)
  where id = p_id;
end;
$$;

-- Recebe fiado no caixa aberto. Pode ser parcial.
create or replace function public.receber_fiado(p_fiado uuid, p_forma uuid, p_valor numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fiado public.fiados;
  v_caixa uuid;
  v_forma record;
  v_valor numeric := round(coalesce(p_valor, 0), 2);
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para receber.');
  v_caixa := plataforma.caixa_aberto();
  if v_caixa is null then
    raise exception 'Abra o caixa para receber.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  select * into v_fiado from public.fiados f where f.id = p_fiado and f.loja_id = plataforma.loja_atual() for update;
  if v_fiado.id is null or v_fiado.estado <> 'aberto' then
    raise exception 'Este fiado não está em aberto.' using errcode = 'P0001', hint = 'fiado_fechado';
  end if;
  select f.id, f.tipo, f.taxa into v_forma from public.formas_pagamento f
  where f.id = p_forma and f.loja_id = plataforma.loja_atual() and f.ativa and f.tipo <> 'fiado';
  if v_forma.id is null then
    raise exception 'Escolha como o cliente pagou.' using errcode = 'P0001', hint = 'forma_invalida';
  end if;
  if v_valor <= 0 or v_valor > v_fiado.valor - v_fiado.recebido then
    raise exception 'Valor inválido. Em aberto: %.', plataforma.brl(v_fiado.valor - v_fiado.recebido)
      using errcode = 'P0001', hint = 'valor_invalido';
  end if;
  insert into public.fiados_recebimentos (fiado_id, tenant_id, loja_id, caixa_id, forma_id, tipo, valor, taxa, quem)
  values (p_fiado, v_fiado.tenant_id, v_fiado.loja_id, v_caixa, v_forma.id, v_forma.tipo, v_valor, v_forma.taxa, auth.uid());
  update public.fiados set recebido = recebido + v_valor,
    estado = case when recebido + v_valor >= valor then 'recebido' else 'aberto' end
  where id = p_fiado;
  return jsonb_build_object('restante', v_fiado.valor - v_fiado.recebido - v_valor);
end;
$$;

-- ---------------------------------------------------------------------------
-- Execução: authenticated chama as funções do app; anon nenhuma.
-- ---------------------------------------------------------------------------

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.definir_pin(text)',
    'public.tenho_pin()',
    'public.configurar_pdv(jsonb)',
    'public.salvar_cliente(jsonb)',
    'public.buscar_clientes(text, int)',
    'public.abrir_caixa(numeric)',
    'public.movimentar_caixa(text, numeric, text)',
    'public.resumo_caixa(uuid)',
    'public.fechar_caixa(numeric)',
    'public.salvar_kit(jsonb)',
    'public.buscar_itens_venda(text, int)',
    'public.finalizar_venda(jsonb)',
    'public.cancelar_venda(uuid, text)',
    'public.receber_fiado(uuid, uuid, numeric)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
