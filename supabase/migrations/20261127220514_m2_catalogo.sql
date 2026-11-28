-- M2: catálogo. Marcas, produtos, variações por volume, custo, histórico de preço,
-- importação por planilha e fotos.
--
-- Modelo:
--   public.marcas                -> lista de marcas do tenant
--   public.produtos              -> o produto como o cliente conhece
--   public.variacoes             -> o que se vende e se conta no estoque (ex.: 50 ml)
--   public.variacoes_custo       -> custo da variação, separado para o caixa nunca ler
--   public.historico_precos      -> mudanças de preço e de custo
--   public.importacoes_catalogo  -> registro de cada carga por planilha
--
-- Mesmas regras do M1: tenant_id e loja_id vêm da sessão (default + política),
-- a escrita fica com dono e gerente, e nada é apagado: só inativado.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Funções de apoio
-- ---------------------------------------------------------------------------

-- unaccent não é imutável; esta versão fixa o dicionário e pode ir em índice.
create or replace function plataforma.sem_acento(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, '')))
$$;

-- Dígito verificador de EAN-8, UPC-A (12) e EAN-13.
create or replace function plataforma.ean_valido(p text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  v_soma int := 0;
  v_peso int := 3;
  i int;
begin
  if p is null or p !~ '^[0-9]+$' or length(p) not in (8, 12, 13) then
    return false;
  end if;
  -- Da direita para a esquerda, sem o dígito verificador: pesos 3, 1, 3, 1...
  for i in reverse length(p) - 1 .. 1 loop
    v_soma := v_soma + substr(p, i, 1)::int * v_peso;
    v_peso := 4 - v_peso;
  end loop;
  return (10 - v_soma % 10) % 10 = substr(p, length(p), 1)::int;
end;
$$;

-- Lê número escrito em planilha: "129,90", "1.299,90", "R$ 89,9" ou "129.90".
-- Devolve null se vazio ou inválido; quem chama distingue os dois casos.
create or replace function plataforma.ler_numero(p text)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  s text := regexp_replace(trim(coalesce(p, '')), '^R\$\s*', '');
begin
  if s = '' then
    return null;
  end if;
  if position(',' in s) > 0 then
    s := replace(replace(s, '.', ''), ',', '.');
  end if;
  if s !~ '^[0-9]+(\.[0-9]+)?$' then
    return null;
  end if;
  return round(s::numeric, 2);
end;
$$;

revoke all on function plataforma.sem_acento(text) from public, anon;
revoke all on function plataforma.ean_valido(text) from public, anon;
revoke all on function plataforma.ler_numero(text) from public, anon;
grant execute on function plataforma.sem_acento(text) to authenticated;
grant execute on function plataforma.ean_valido(text) to authenticated;
grant execute on function plataforma.ler_numero(text) to authenticated;

-- Contador por tenant para o código interno (P000001, P000002...).
create table plataforma.contadores (
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  nome text not null,
  valor bigint not null default 0,
  primary key (tenant_id, nome)
);
alter table plataforma.contadores enable row level security;
revoke all on plataforma.contadores from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.marcas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default plataforma.tenant_atual() references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null default plataforma.loja_atual() references public.lojas (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 80),
  ativo boolean not null default true,
  criada_em timestamptz not null default now()
);
create unique index marcas_nome_unico on public.marcas (tenant_id, lower(nome));
create index marcas_loja on public.marcas (loja_id);

create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default plataforma.tenant_atual() references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null default plataforma.loja_atual() references public.lojas (id) on delete cascade,
  marca_id uuid references public.marcas (id) on delete restrict,
  nome text not null check (length(trim(nome)) between 2 and 150),
  tipo text not null check (tipo in ('perfume', 'cosmetico', 'corpo', 'acessorio', 'outro')),
  concentracao text check (concentracao in ('parfum', 'edp', 'edt', 'edc', 'body_splash', 'outro')),
  genero text check (genero in ('feminino', 'masculino', 'compartilhavel')),
  descricao text check (length(descricao) <= 500),
  foto_path text,
  ativo boolean not null default true,
  -- Texto de busca sem acento (marca + nome), mantido por gatilho.
  busca text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint concentracao_so_perfume check (concentracao is null or tipo = 'perfume')
);
-- Nome único por marca e concentração: evita duplicata na planilha.
create unique index produtos_chave on public.produtos (
  tenant_id,
  coalesce(marca_id, '00000000-0000-0000-0000-000000000000'::uuid),
  lower(nome),
  coalesce(concentracao, '')
);
create index produtos_marca on public.produtos (marca_id);
create index produtos_loja on public.produtos (loja_id);
create index produtos_busca on public.produtos using gin (busca extensions.gin_trgm_ops);

create table public.variacoes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default plataforma.tenant_atual() references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null default plataforma.loja_atual() references public.lojas (id) on delete cascade,
  produto_id uuid not null references public.produtos (id) on delete restrict,
  nome text not null check (length(trim(nome)) between 1 and 40),
  volume numeric(10, 2) check (volume > 0),
  unidade text not null default 'un' check (unidade in ('ml', 'g', 'un')),
  ean text check (ean is null or plataforma.ean_valido(ean)),
  codigo text not null check (length(trim(codigo)) between 1 and 30),
  preco_venda numeric(12, 2) check (preco_venda > 0),
  ativo boolean not null default true,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  constraint ativa_com_preco check (not ativo or preco_venda is not null)
);
create unique index variacoes_ean_unico on public.variacoes (tenant_id, ean) where ean is not null;
create unique index variacoes_codigo_unico on public.variacoes (tenant_id, lower(codigo));
create index variacoes_produto on public.variacoes (produto_id);
create index variacoes_loja on public.variacoes (loja_id);

create table public.variacoes_custo (
  variacao_id uuid primary key references public.variacoes (id) on delete cascade,
  tenant_id uuid not null default plataforma.tenant_atual() references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null default plataforma.loja_atual() references public.lojas (id) on delete cascade,
  custo numeric(12, 2) not null check (custo > 0),
  atualizado_em timestamptz not null default now()
);
create index variacoes_custo_tenant on public.variacoes_custo (tenant_id);
create index variacoes_custo_loja on public.variacoes_custo (loja_id);

create table public.historico_precos (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  variacao_id uuid not null references public.variacoes (id) on delete cascade,
  campo text not null check (campo in ('preco', 'custo')),
  valor_anterior numeric(12, 2),
  valor_novo numeric(12, 2),
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index historico_precos_variacao on public.historico_precos (variacao_id, quando desc);
create index historico_precos_tenant on public.historico_precos (tenant_id);
create index historico_precos_loja on public.historico_precos (loja_id);

create table public.importacoes_catalogo (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default plataforma.tenant_atual() references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null default plataforma.loja_atual() references public.lojas (id) on delete cascade,
  quem uuid default auth.uid() references auth.users (id) on delete set null,
  arquivo text,
  produtos_criados int not null default 0,
  variacoes_criadas int not null default 0,
  variacoes_atualizadas int not null default 0,
  linhas_com_erro int not null default 0,
  criada_em timestamptz not null default now()
);
create index importacoes_catalogo_tenant on public.importacoes_catalogo (tenant_id, criada_em desc);
create index importacoes_catalogo_loja on public.importacoes_catalogo (loja_id);

-- ---------------------------------------------------------------------------
-- Gatilhos
-- ---------------------------------------------------------------------------

create trigger produtos_atualizado before update on public.produtos
  for each row execute function plataforma.tocar_atualizado();

create or replace function plataforma.variacao_atualizada()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizada_em := now();
  return new;
end;
$$;
create trigger variacoes_atualizada before update on public.variacoes
  for each row execute function plataforma.variacao_atualizada();

-- Texto de busca do produto: marca + nome, sem acento.
create or replace function plataforma.produto_busca()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.busca := plataforma.sem_acento(
    coalesce((select m.nome from public.marcas m where m.id = new.marca_id), '') || ' ' || new.nome
  );
  return new;
end;
$$;
create trigger produtos_busca before insert or update of nome, marca_id on public.produtos
  for each row execute function plataforma.produto_busca();

-- Renomear a marca refaz a busca dos produtos dela.
create or replace function plataforma.marca_renomeada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.produtos p
  set busca = plataforma.sem_acento(new.nome || ' ' || p.nome)
  where p.marca_id = new.id;
  return null;
end;
$$;
create trigger marcas_renomeada after update of nome on public.marcas
  for each row when (old.nome is distinct from new.nome)
  execute function plataforma.marca_renomeada();

-- Inativar o produto inativa todas as variações. Reativar não reativa sozinho.
create or replace function plataforma.produto_inativado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.variacoes set ativo = false where produto_id = new.id and ativo;
  return null;
end;
$$;
create trigger produtos_inativado after update of ativo on public.produtos
  for each row when (old.ativo and not new.ativo)
  execute function plataforma.produto_inativado();

-- Variação ativa exige produto ativo.
create or replace function plataforma.variacao_produto_ativo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.ativo and not exists (select 1 from public.produtos p where p.id = new.produto_id and p.ativo) then
    raise exception 'Ative o produto antes de ativar a variação.' using errcode = 'P0001', hint = 'produto_inativo';
  end if;
  return new;
end;
$$;
create trigger variacoes_produto_ativo before insert or update of ativo, produto_id on public.variacoes
  for each row execute function plataforma.variacao_produto_ativo();

-- Código interno gerado quando não informado. Pula códigos já usados à mão.
create or replace function plataforma.variacao_codigo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n bigint;
  v_codigo text;
begin
  if nullif(trim(coalesce(new.codigo, '')), '') is not null then
    new.codigo := trim(new.codigo);
    return new;
  end if;
  loop
    insert into plataforma.contadores as c (tenant_id, nome, valor)
    values (new.tenant_id, 'codigo_variacao', 1)
    on conflict (tenant_id, nome) do update set valor = c.valor + 1
    returning valor into v_n;
    v_codigo := 'P' || lpad(v_n::text, 6, '0');
    exit when not exists (
      select 1 from public.variacoes v where v.tenant_id = new.tenant_id and lower(v.codigo) = lower(v_codigo)
    );
  end loop;
  new.codigo := v_codigo;
  return new;
end;
$$;
create trigger variacoes_codigo before insert on public.variacoes
  for each row execute function plataforma.variacao_codigo();

-- Histórico de preço. Variação criada na mesma transação não gera histórico.
create or replace function plataforma.historico_preco()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.preco_venda is distinct from new.preco_venda then
    insert into public.historico_precos (tenant_id, loja_id, variacao_id, campo, valor_anterior, valor_novo, quem)
    values (new.tenant_id, new.loja_id, new.id, 'preco', old.preco_venda, new.preco_venda, auth.uid());
  end if;
  return null;
end;
$$;
create trigger variacoes_historico_preco after update of preco_venda on public.variacoes
  for each row execute function plataforma.historico_preco();

create or replace function plataforma.historico_custo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_variacao uuid := coalesce(new.variacao_id, old.variacao_id);
  v_anterior numeric := case when tg_op = 'INSERT' then null else old.custo end;
  v_novo numeric := case when tg_op = 'DELETE' then null else new.custo end;
  v_criada timestamptz;
begin
  if v_anterior is not distinct from v_novo then
    return null;
  end if;
  -- now() é o início da transação: custo informado junto com a criação não conta.
  select v.criada_em into v_criada from public.variacoes v where v.id = v_variacao;
  if tg_op = 'INSERT' and v_criada >= now() then
    return null;
  end if;
  insert into public.historico_precos (tenant_id, loja_id, variacao_id, campo, valor_anterior, valor_novo, quem)
  values (
    coalesce(new.tenant_id, old.tenant_id), coalesce(new.loja_id, old.loja_id), v_variacao,
    'custo', v_anterior, v_novo, auth.uid()
  );
  return null;
end;
$$;
create trigger variacoes_custo_historico after insert or update or delete on public.variacoes_custo
  for each row execute function plataforma.historico_custo();

create trigger variacoes_custo_atualizado before update on public.variacoes_custo
  for each row execute function plataforma.tocar_atualizado();

-- ---------------------------------------------------------------------------
-- Permissões de tabela
-- ---------------------------------------------------------------------------

revoke all on public.marcas, public.produtos, public.variacoes, public.variacoes_custo,
  public.historico_precos, public.importacoes_catalogo from anon, authenticated;

grant select, insert on public.marcas to authenticated;
grant update (nome, ativo) on public.marcas to authenticated;

grant select, insert on public.produtos to authenticated;
grant update (marca_id, nome, tipo, concentracao, genero, descricao, foto_path, ativo) on public.produtos to authenticated;

grant select, insert on public.variacoes to authenticated;
grant update (nome, volume, unidade, ean, codigo, preco_venda, ativo) on public.variacoes to authenticated;

grant select, insert, delete on public.variacoes_custo to authenticated;
grant update (custo) on public.variacoes_custo to authenticated;

grant select on public.historico_precos to authenticated;
grant select, insert on public.importacoes_catalogo to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.marcas enable row level security;
alter table public.produtos enable row level security;
alter table public.variacoes enable row level security;
alter table public.variacoes_custo enable row level security;
alter table public.historico_precos enable row level security;
alter table public.importacoes_catalogo enable row level security;

-- marcas: todos leem; dono e gerente criam e editam.
create policy "marcas: membro lê" on public.marcas
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()));
create policy "marcas: dono e gerente inserem" on public.marcas
  for insert to authenticated
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "marcas: dono e gerente editam" on public.marcas
  for update to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'))
  with check (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

-- produtos e variações: o caixa só enxerga o que está ativo.
create policy "produtos: membro lê" on public.produtos
  for select to authenticated
  using (
    tenant_id = (select plataforma.tenant_atual())
    and (ativo or (select plataforma.papel_atual()) in ('dono', 'gerente'))
  );
create policy "produtos: dono e gerente inserem" on public.produtos
  for insert to authenticated
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "produtos: dono e gerente editam" on public.produtos
  for update to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'))
  with check (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

create policy "variacoes: membro lê" on public.variacoes
  for select to authenticated
  using (
    tenant_id = (select plataforma.tenant_atual())
    and (ativo or (select plataforma.papel_atual()) in ('dono', 'gerente'))
  );
create policy "variacoes: dono e gerente inserem" on public.variacoes
  for insert to authenticated
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "variacoes: dono e gerente editam" on public.variacoes
  for update to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'))
  with check (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

-- custo: só dono e gerente, em qualquer operação. O caixa não lê nem pela API.
create policy "custo: dono e gerente leem" on public.variacoes_custo
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));
create policy "custo: dono e gerente inserem" on public.variacoes_custo
  for insert to authenticated
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "custo: dono e gerente editam" on public.variacoes_custo
  for update to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'))
  with check (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));
create policy "custo: dono e gerente apagam" on public.variacoes_custo
  for delete to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

-- histórico: só leitura, para dono e gerente. Escrita só pelos gatilhos.
create policy "historico: dono e gerente leem" on public.historico_precos
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

create policy "importacoes: dono e gerente leem" on public.importacoes_catalogo
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));
create policy "importacoes: dono e gerente inserem" on public.importacoes_catalogo
  for insert to authenticated
  with check (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );

-- ---------------------------------------------------------------------------
-- Funções do app (security invoker: a RLS de quem chama vale dentro delas)
-- ---------------------------------------------------------------------------

create or replace function plataforma.exigir_catalogo()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if plataforma.tenant_atual() is null or plataforma.papel_atual() not in ('dono', 'gerente') then
    raise exception 'Só dono e gerente alteram o catálogo.' using errcode = '42501', hint = 'sem_permissao';
  end if;
end;
$$;
revoke all on function plataforma.exigir_catalogo() from public, anon;
grant execute on function plataforma.exigir_catalogo() to authenticated;

-- Acha a marca pelo nome, sem diferenciar maiúsculas, ou cria.
create or replace function plataforma.marca_por_nome(p_nome text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_nome text := nullif(trim(coalesce(p_nome, '')), '');
begin
  if v_nome is null then
    return null;
  end if;
  select m.id into v_id from public.marcas m where lower(m.nome) = lower(v_nome);
  if v_id is null then
    insert into public.marcas (nome) values (v_nome) returning id into v_id;
  end if;
  return v_id;
end;
$$;
revoke all on function plataforma.marca_por_nome(text) from public, anon;
grant execute on function plataforma.marca_por_nome(text) to authenticated;

-- Nome da variação a partir do volume: 50 -> "50 ml", 7.5 -> "7,5 ml".
create or replace function plataforma.nome_variacao(p_volume numeric, p_unidade text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_volume is null then 'Única'
    else replace(trim_scale(p_volume)::text, '.', ',') || ' ' || p_unidade
  end
$$;
revoke all on function plataforma.nome_variacao(numeric, text) from public, anon;
grant execute on function plataforma.nome_variacao(numeric, text) to authenticated;

-- Salva o produto e as variações numa transação.
-- p: {id?, novo?, marca, nome, tipo, concentracao, genero, descricao, foto_path, ativo,
--     variacoes: [{id?, volume, unidade, ean, codigo, preco_venda, custo, ativo}]}
create or replace function public.salvar_produto(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  -- novo = true: o id veio do navegador (a foto já foi enviada para a pasta dele).
  v_novo boolean := v_id is null or coalesce((p ->> 'novo')::boolean, false);
  v_marca uuid;
  v_ativo boolean := coalesce((p ->> 'ativo')::boolean, true);
  v_var jsonb;
  v_indice int;
  v_var_id uuid;
  v_volume numeric;
  v_unidade text;
  v_ean text;
  v_custo numeric;
  v_conflito record;
begin
  perform plataforma.exigir_catalogo();
  if jsonb_typeof(p -> 'variacoes') is distinct from 'array' or jsonb_array_length(p -> 'variacoes') = 0 then
    raise exception 'O produto precisa de pelo menos uma variação.' using errcode = 'P0001', hint = 'sem_variacao';
  end if;

  v_marca := plataforma.marca_por_nome(p ->> 'marca');

  begin
    if v_novo then
      insert into public.produtos (id, marca_id, nome, tipo, concentracao, genero, descricao, foto_path, ativo)
      values (
        coalesce(v_id, gen_random_uuid()), v_marca, trim(p ->> 'nome'), p ->> 'tipo', nullif(p ->> 'concentracao', ''), nullif(p ->> 'genero', ''),
        nullif(trim(coalesce(p ->> 'descricao', '')), ''), nullif(p ->> 'foto_path', ''), v_ativo
      )
      returning id into v_id;
    else
      update public.produtos set
        marca_id = v_marca,
        nome = trim(p ->> 'nome'),
        tipo = p ->> 'tipo',
        concentracao = nullif(p ->> 'concentracao', ''),
        genero = nullif(p ->> 'genero', ''),
        descricao = nullif(trim(coalesce(p ->> 'descricao', '')), ''),
        foto_path = nullif(p ->> 'foto_path', ''),
        ativo = v_ativo
      where id = v_id;
      if not found then
        raise exception 'Produto não encontrado.' using errcode = 'P0002', hint = 'nao_encontrado';
      end if;
    end if;
  exception when unique_violation then
    raise exception 'Já existe um produto com este nome, marca e concentração.'
      using errcode = 'P0001', hint = 'produto_duplicado';
  end;

  for v_var, v_indice in select e.value, e.ordinality - 1 from jsonb_array_elements(p -> 'variacoes') with ordinality e loop
    v_var_id := nullif(v_var ->> 'id', '')::uuid;
    v_volume := plataforma.ler_numero(v_var ->> 'volume');
    v_unidade := coalesce(nullif(v_var ->> 'unidade', ''), case when v_volume is null then 'un' else 'ml' end);
    v_ean := nullif(regexp_replace(coalesce(v_var ->> 'ean', ''), '\s', '', 'g'), '');
    v_custo := plataforma.ler_numero(v_var ->> 'custo');

    if v_ean is not null and not plataforma.ean_valido(v_ean) then
      raise exception 'EAN inválido. Confira os números.' using errcode = 'P0001', hint = 'ean_invalido', detail = v_indice::text;
    end if;
    if v_ean is not null then
      select v.id, pr.id as produto_id, pr.nome into v_conflito
      from public.variacoes v join public.produtos pr on pr.id = v.produto_id
      where v.ean = v_ean and v.id is distinct from v_var_id;
      if found then
        raise exception 'Este EAN já está no produto "%".', v_conflito.nome
          using errcode = 'P0001', hint = 'ean_duplicado', detail = v_indice || '|' || v_conflito.produto_id;
      end if;
    end if;

    if v_ativo and coalesce((v_var ->> 'ativo')::boolean, true) and nullif(v_var ->> 'preco_venda', '') is null then
      raise exception 'Variação ativa precisa de preço de venda.'
        using errcode = 'P0001', hint = 'preco_obrigatorio', detail = v_indice::text;
    end if;

    begin
      if v_var_id is null then
        insert into public.variacoes (produto_id, nome, volume, unidade, ean, codigo, preco_venda, ativo)
        values (
          v_id, plataforma.nome_variacao(v_volume, v_unidade), v_volume, v_unidade, v_ean,
          nullif(trim(coalesce(v_var ->> 'codigo', '')), ''), plataforma.ler_numero(v_var ->> 'preco_venda'),
          v_ativo and coalesce((v_var ->> 'ativo')::boolean, true)
        )
        returning id into v_var_id;
      else
        update public.variacoes set
          nome = plataforma.nome_variacao(v_volume, v_unidade),
          volume = v_volume,
          unidade = v_unidade,
          ean = v_ean,
          codigo = coalesce(nullif(trim(coalesce(v_var ->> 'codigo', '')), ''), codigo),
          preco_venda = plataforma.ler_numero(v_var ->> 'preco_venda'),
          ativo = v_ativo and coalesce((v_var ->> 'ativo')::boolean, true)
        where id = v_var_id and produto_id = v_id;
        if not found then
          raise exception 'Variação não encontrada.' using errcode = 'P0002', hint = 'nao_encontrado';
        end if;
      end if;
    exception when unique_violation then
      raise exception 'Este código interno já é usado por outra variação.'
        using errcode = 'P0001', hint = 'codigo_duplicado', detail = v_indice::text;
    when check_violation then
      raise exception 'Confira os dados da variação: volume, preço e EAN.'
        using errcode = 'P0001', hint = 'variacao_invalida', detail = v_indice::text;
    end;

    if v_custo is null then
      delete from public.variacoes_custo where variacao_id = v_var_id;
    else
      insert into public.variacoes_custo (variacao_id, custo) values (v_var_id, v_custo)
      on conflict (variacao_id) do update set custo = excluded.custo;
    end if;
  end loop;

  return v_id;
end;
$$;

-- Busca do catálogo: nome ou marca (sem acento), EAN ou código interno.
-- A RLS de quem chama decide o que aparece (o caixa não vê inativos).
create or replace function public.buscar_catalogo(
  p_termo text default null,
  p_marca uuid default null,
  p_tipo text default null,
  p_situacao text default 'ativos',
  p_limite int default 50,
  p_inicio int default 0
)
returns table (
  id uuid,
  nome text,
  marca text,
  tipo text,
  concentracao text,
  genero text,
  foto_path text,
  ativo boolean,
  preco_min numeric,
  preco_max numeric,
  variacoes jsonb,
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
  achados as (
    select pr.*
    from public.produtos pr, termo t
    where (p_marca is null or pr.marca_id = p_marca)
      and (p_tipo is null or pr.tipo = p_tipo)
      and (
        coalesce(p_situacao, 'ativos') = 'todos'
        or (p_situacao = 'ativos' and pr.ativo)
        or (p_situacao = 'inativos' and not pr.ativo)
      )
      and (
        t.texto is null
        or pr.busca like '%' || t.texto || '%'
        or exists (
          select 1 from public.variacoes v
          where v.produto_id = pr.id and (v.ean = t.codigo or lower(v.codigo) = lower(t.codigo))
        )
      )
  )
  select
    a.id,
    a.nome,
    m.nome as marca,
    a.tipo,
    a.concentracao,
    a.genero,
    a.foto_path,
    a.ativo,
    (select min(v.preco_venda) from public.variacoes v where v.produto_id = a.id and v.ativo),
    (select max(v.preco_venda) from public.variacoes v where v.produto_id = a.id and v.ativo),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'nome', v.nome, 'ean', v.ean, 'codigo', v.codigo, 'preco_venda', v.preco_venda, 'ativo', v.ativo
      ) order by v.volume nulls last, v.nome)
      from public.variacoes v where v.produto_id = a.id
    ), '[]'::jsonb),
    count(*) over ()
  from achados a
  left join public.marcas m on m.id = a.marca_id
  order by coalesce(m.nome, ''), a.nome
  limit least(greatest(coalesce(p_limite, 50), 1), 200)
  offset greatest(coalesce(p_inicio, 0), 0)
$$;

-- Carga por planilha. Com p_confirmar = false só valida e conta (prévia).
-- Com true, grava as linhas válidas; cada linha em sua própria subtransação.
-- p_linhas: [{linha, marca, nome, tipo, concentracao, genero, volume, unidade,
--             ean, codigo, preco_venda, custo, ativo}], tudo como texto.
create or replace function public.importar_catalogo(p_linhas jsonb, p_confirmar boolean, p_arquivo text default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
  v_linha int;
  v_erros text[];
  v_lista_erros jsonb := '[]'::jsonb;
  v_marca text;
  v_marca_id uuid;
  v_nome text;
  v_tipo text;
  v_conc text;
  v_genero text;
  v_volume numeric;
  v_unidade text;
  v_ean text;
  v_codigo text;
  v_preco numeric;
  v_custo numeric;
  v_ativo boolean;
  v_txt text;
  v_chave text;
  v_eans text[] := '{}';
  v_codigos text[] := '{}';
  v_chaves_novas text[] := '{}';
  v_var_id uuid;
  v_var_produto uuid;
  v_outro uuid;
  v_produto uuid;
  v_produto_novo boolean;
  n_produtos int := 0;
  n_novas int := 0;
  n_atualizadas int := 0;
  v_importacao uuid;
begin
  perform plataforma.exigir_catalogo();
  if jsonb_typeof(p_linhas) is distinct from 'array' then
    raise exception 'Arquivo sem linhas.' using errcode = 'P0001', hint = 'sem_linhas';
  end if;
  if jsonb_array_length(p_linhas) > 2000 then
    raise exception 'O arquivo tem mais de 2.000 linhas. Divida em partes.' using errcode = 'P0001', hint = 'muitas_linhas';
  end if;

  for r in select e.value as v, e.ordinality as n from jsonb_array_elements(p_linhas) with ordinality e loop
    v_linha := coalesce(nullif(r.v ->> 'linha', '')::int, r.n::int + 1);
    v_erros := '{}';

    v_marca := nullif(trim(coalesce(r.v ->> 'marca', '')), '');
    v_nome := nullif(trim(coalesce(r.v ->> 'nome', '')), '');
    v_tipo := nullif(lower(trim(coalesce(r.v ->> 'tipo', ''))), '');
    v_conc := nullif(lower(trim(coalesce(r.v ->> 'concentracao', ''))), '');
    v_genero := nullif(lower(trim(coalesce(r.v ->> 'genero', ''))), '');

    if v_nome is null or length(v_nome) < 2 then
      v_erros := array_append(v_erros, 'Informe o nome do produto.');
    elsif length(v_nome) > 150 then
      v_erros := array_append(v_erros, 'Nome com mais de 150 caracteres.');
    end if;
    if v_marca is not null and length(v_marca) > 80 then
      v_erros := array_append(v_erros, 'Marca com mais de 80 caracteres.');
    end if;
    if v_tipo is null or v_tipo not in ('perfume', 'cosmetico', 'corpo', 'acessorio', 'outro') then
      v_erros := array_append(v_erros, 'Tipo inválido. Use perfume, cosmético, cuidados com o corpo, acessório ou outro.');
    end if;
    if v_conc is not null and v_conc not in ('parfum', 'edp', 'edt', 'edc', 'body_splash', 'outro') then
      v_erros := array_append(v_erros, 'Concentração inválida.');
    elsif v_conc is not null and v_tipo is distinct from 'perfume' then
      v_erros := array_append(v_erros, 'Concentração só vale para perfume.');
    end if;
    if v_genero is not null and v_genero not in ('feminino', 'masculino', 'compartilhavel') then
      v_erros := array_append(v_erros, 'Gênero inválido. Use feminino, masculino ou compartilhável.');
    end if;

    v_txt := r.v ->> 'volume';
    v_volume := plataforma.ler_numero(v_txt);
    if nullif(trim(coalesce(v_txt, '')), '') is not null and (v_volume is null or v_volume <= 0) then
      v_erros := array_append(v_erros, 'Volume inválido.');
    end if;
    v_unidade := coalesce(
      nullif(lower(trim(coalesce(r.v ->> 'unidade', ''))), ''),
      case when v_volume is null then 'un' else 'ml' end
    );
    if v_unidade not in ('ml', 'g', 'un') then
      v_erros := array_append(v_erros, 'Unidade inválida. Use ml, g ou un.');
    end if;

    v_ean := nullif(regexp_replace(coalesce(r.v ->> 'ean', ''), '\s', '', 'g'), '');
    if v_ean is not null and not plataforma.ean_valido(v_ean) then
      v_erros := array_append(v_erros, 'EAN inválido.');
    elsif v_ean is not null and v_ean = any (v_eans) then
      v_erros := array_append(v_erros, 'EAN repetido no arquivo.');
    end if;

    v_codigo := nullif(trim(coalesce(r.v ->> 'codigo', '')), '');
    if v_codigo is not null and length(v_codigo) > 30 then
      v_erros := array_append(v_erros, 'Código com mais de 30 caracteres.');
    elsif v_codigo is not null and lower(v_codigo) = any (v_codigos) then
      v_erros := array_append(v_erros, 'Código repetido no arquivo.');
    end if;

    v_txt := r.v ->> 'preco_venda';
    v_preco := plataforma.ler_numero(v_txt);
    if nullif(trim(coalesce(v_txt, '')), '') is not null and (v_preco is null or v_preco <= 0) then
      v_erros := array_append(v_erros, 'Preço de venda inválido.');
    end if;
    v_txt := r.v ->> 'custo';
    v_custo := plataforma.ler_numero(v_txt);
    if nullif(trim(coalesce(v_txt, '')), '') is not null and (v_custo is null or v_custo <= 0) then
      v_erros := array_append(v_erros, 'Custo inválido.');
    end if;

    v_txt := plataforma.sem_acento(trim(coalesce(r.v ->> 'ativo', '')));
    v_ativo := case
      when v_txt in ('', 'sim', 's', 'true', '1', 'ativo') then true
      when v_txt in ('nao', 'n', 'false', '0', 'inativo') then false
    end;
    if v_ativo is null then
      v_erros := array_append(v_erros, 'Ativo deve ser sim ou não.');
    elsif v_ativo and v_preco is null then
      v_erros := array_append(v_erros, 'Informe o preço de venda.');
    end if;

    if cardinality(v_erros) = 0 then
      if v_ean is not null then v_eans := v_eans || v_ean; end if;
      if v_codigo is not null then v_codigos := v_codigos || lower(v_codigo); end if;

      -- Localiza a variação: EAN, depois código, depois produto + volume.
      v_var_id := null;
      v_var_produto := null;
      if v_ean is not null then
        select v.id, v.produto_id into v_var_id, v_var_produto from public.variacoes v where v.ean = v_ean;
      end if;
      if v_codigo is not null then
        select v.id into v_outro from public.variacoes v where lower(v.codigo) = lower(v_codigo);
        if v_var_id is null then
          select v.id, v.produto_id into v_var_id, v_var_produto from public.variacoes v where v.id = v_outro;
        elsif v_outro is not null and v_outro <> v_var_id then
          v_erros := array_append(v_erros, 'O código já é de outra variação, diferente da que tem este EAN.');
        end if;
      end if;

      select m.id into v_marca_id from public.marcas m where lower(m.nome) = lower(v_marca);
      v_chave := coalesce(lower(v_marca), '') || '|' || lower(coalesce(v_nome, '')) || '|' || coalesce(v_conc, '');
      select pr.id into v_produto
      from public.produtos pr
      where pr.marca_id is not distinct from v_marca_id
        and lower(pr.nome) = lower(v_nome)
        and coalesce(pr.concentracao, '') = coalesce(v_conc, '')
        and (v_marca is null or v_marca_id is not null);

      if v_var_id is null and v_produto is not null then
        select v.id, v.produto_id into v_var_id, v_var_produto
        from public.variacoes v
        where v.produto_id = v_produto
          and v.ean is null
          and v.nome = plataforma.nome_variacao(v_volume, v_unidade)
        limit 1;
      end if;
      v_produto_novo := v_var_id is null and v_produto is null and not (v_chave = any (v_chaves_novas));
    end if;

    if cardinality(v_erros) > 0 then
      v_lista_erros := v_lista_erros || jsonb_build_object('linha', v_linha, 'mensagem', array_to_string(v_erros, ' '));
      continue;
    end if;

    if not p_confirmar then
      if v_produto_novo then
        n_produtos := n_produtos + 1;
        v_chaves_novas := v_chaves_novas || v_chave;
      end if;
      if v_var_id is null then n_novas := n_novas + 1; else n_atualizadas := n_atualizadas + 1; end if;
      continue;
    end if;

    begin
      v_marca_id := plataforma.marca_por_nome(v_marca);
      if v_var_id is null then
        if v_produto is null then
          insert into public.produtos (marca_id, nome, tipo, concentracao, genero)
          values (v_marca_id, v_nome, v_tipo, v_conc, v_genero)
          returning id into v_produto;
        end if;
        if v_ativo then
          update public.produtos set ativo = true where id = v_produto and not ativo;
        end if;
        insert into public.variacoes (produto_id, nome, volume, unidade, ean, codigo, preco_venda, ativo)
        values (v_produto, plataforma.nome_variacao(v_volume, v_unidade), v_volume, v_unidade, v_ean, v_codigo, v_preco, v_ativo)
        returning id into v_var_id;
      else
        update public.produtos set tipo = v_tipo, genero = coalesce(v_genero, genero),
          ativo = ativo or v_ativo
        where id = v_var_produto;
        update public.variacoes set
          nome = plataforma.nome_variacao(v_volume, v_unidade),
          volume = v_volume,
          unidade = v_unidade,
          ean = coalesce(v_ean, ean),
          codigo = coalesce(v_codigo, codigo),
          preco_venda = coalesce(v_preco, preco_venda),
          ativo = v_ativo
        where id = v_var_id;
      end if;
      -- Na planilha, custo vazio mantém o custo atual.
      if v_custo is not null then
        insert into public.variacoes_custo (variacao_id, custo) values (v_var_id, v_custo)
        on conflict (variacao_id) do update set custo = excluded.custo;
      end if;

      if v_produto_novo then n_produtos := n_produtos + 1; end if;
      if v_var_produto is null then n_novas := n_novas + 1; else n_atualizadas := n_atualizadas + 1; end if;
    exception when others then
      v_lista_erros := v_lista_erros || jsonb_build_object(
        'linha', v_linha,
        'mensagem', case
          when sqlstate = '23505' then 'Já existe um produto ou variação com estes dados.'
          when sqlstate = 'P0001' then sqlerrm
          else 'Não foi possível gravar esta linha.'
        end
      );
    end;
  end loop;

  if p_confirmar then
    insert into public.importacoes_catalogo (arquivo, produtos_criados, variacoes_criadas, variacoes_atualizadas, linhas_com_erro)
    values (left(p_arquivo, 200), n_produtos, n_novas, n_atualizadas, jsonb_array_length(v_lista_erros))
    returning id into v_importacao;
  end if;

  return jsonb_build_object(
    'produtos_novos', n_produtos,
    'variacoes_novas', n_novas,
    'variacoes_atualizadas', n_atualizadas,
    'erros', v_lista_erros,
    'importacao_id', v_importacao
  );
end;
$$;

revoke all on function public.salvar_produto(jsonb) from public, anon;
revoke all on function public.buscar_catalogo(text, uuid, text, text, int, int) from public, anon;
revoke all on function public.importar_catalogo(jsonb, boolean, text) from public, anon;
grant execute on function public.salvar_produto(jsonb) to authenticated;
grant execute on function public.buscar_catalogo(text, uuid, text, text, int, int) to authenticated;
grant execute on function public.importar_catalogo(jsonb, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Checklist de ativação: agora exige uma variação ativa com preço.
-- ---------------------------------------------------------------------------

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
  v_produto boolean;
begin
  if v_tenant is null then
    raise exception 'Sem loja na sessão.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  select exists (select 1 from public.usuarios_loja where tenant_id = v_tenant and papel = 'caixa' and estado = 'ativo')
    into v_caixa;
  select exists (select 1 from public.formas_pagamento where tenant_id = v_tenant and ativa)
    into v_forma;
  select exists (
    select 1 from public.variacoes v join public.produtos p on p.id = v.produto_id
    where v.tenant_id = v_tenant and v.ativo and v.preco_venda is not null and p.ativo
  ) into v_produto;
  return jsonb_build_object(
    'caixa', v_caixa,
    'forma_pagamento', v_forma,
    'produto', v_produto,
    'catalogo_disponivel', true,
    'completo', v_caixa and v_forma and v_produto
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Fotos: bucket privado. Caminho produtos/<tenant_id>/produto/<produto_id>/<arquivo>.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "produtos: membro lê foto" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'produtos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
  );

create policy "produtos: dono e gerente enviam foto" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'produtos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );

create policy "produtos: dono e gerente trocam foto" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'produtos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  )
  with check (
    bucket_id = 'produtos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );

create policy "produtos: dono e gerente removem foto" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'produtos'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
