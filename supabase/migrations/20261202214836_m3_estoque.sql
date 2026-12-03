-- M3: estoque. Locais, saldo por variação e local, movimentos, entrada de mercadoria,
-- contagem (inicial e periódica), ajuste, transferência, estoque mínimo e perdas.
--
-- Modelo:
--   public.locais_estoque     -> onde o estoque fica ("Loja" é o padrão e o que vende)
--   public.saldos             -> quantidade por variação e local
--   public.movimentos         -> toda mudança de saldo, com o custo do momento
--   public.variacoes_estoque  -> estoque mínimo da variação
--   public.entradas(_itens)   -> entrada de mercadoria
--   public.contagens(_itens)  -> contagem inicial e periódica
--   public.perdas             -> baixa por perda, com aprovação
--   public.perdas_valores     -> valor da perda aprovada (separado para o caixa não ler)
--
-- Regra central: o app só LÊ estas tabelas (pela RLS). Toda escrita passa por funções
-- do banco, que conferem o papel, travam o saldo e gravam o movimento junto.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.locais_estoque (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 40),
  vende boolean not null default false,
  padrao boolean not null default false,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  constraint vende_ativo check (not vende or ativo),
  constraint padrao_ativo check (not padrao or ativo)
);
create unique index locais_nome_unico on public.locais_estoque (loja_id, lower(nome));
create unique index locais_um_padrao on public.locais_estoque (loja_id) where padrao;
create unique index locais_um_vende on public.locais_estoque (loja_id) where vende;
create index locais_tenant on public.locais_estoque (tenant_id);

create table public.saldos (
  variacao_id uuid not null references public.variacoes (id) on delete restrict,
  local_id uuid not null references public.locais_estoque (id) on delete restrict,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  quantidade int not null default 0,
  atualizado_em timestamptz not null default now(),
  primary key (variacao_id, local_id)
);
create index saldos_local on public.saldos (local_id);
create index saldos_tenant on public.saldos (tenant_id);
create index saldos_loja on public.saldos (loja_id);

create table public.movimentos (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  variacao_id uuid not null references public.variacoes (id) on delete restrict,
  local_id uuid not null references public.locais_estoque (id) on delete restrict,
  tipo text not null check (tipo in (
    'entrada', 'cancelamento_entrada', 'contagem_inicial', 'ajuste', 'perda',
    'transferencia', 'venda', 'devolucao'
  )),
  quantidade int not null,
  custo_unitario numeric(12, 2),
  saldo_apos int not null,
  origem_tipo text check (origem_tipo in ('entrada', 'contagem', 'perda', 'transferencia', 'ajuste', 'venda')),
  origem_id uuid,
  observacao text check (length(observacao) <= 300),
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now(),
  -- A contagem inicial pode não mudar o saldo, mas fica registrada para não se repetir.
  constraint quantidade_nao_zero check (quantidade <> 0 or tipo = 'contagem_inicial')
);
create index movimentos_variacao on public.movimentos (variacao_id, quando desc);
create index movimentos_local on public.movimentos (local_id);
create index movimentos_tenant_tipo on public.movimentos (tenant_id, tipo, quando);
create index movimentos_loja on public.movimentos (loja_id);
create index movimentos_origem on public.movimentos (origem_id) where origem_id is not null;
create index movimentos_quem on public.movimentos (quem);
-- Uma contagem inicial por variação e local.
create unique index movimentos_contagem_inicial on public.movimentos (variacao_id, local_id)
  where tipo = 'contagem_inicial';

create table public.variacoes_estoque (
  variacao_id uuid primary key references public.variacoes (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  minimo int not null check (minimo >= 0),
  atualizado_em timestamptz not null default now()
);
create index variacoes_estoque_tenant on public.variacoes_estoque (tenant_id);
create index variacoes_estoque_loja on public.variacoes_estoque (loja_id);

create table public.entradas (
  id uuid primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  local_id uuid not null references public.locais_estoque (id) on delete restrict,
  data date not null,
  fornecedor text check (length(fornecedor) <= 120),
  documento text check (length(documento) <= 60),
  observacao text check (length(observacao) <= 300),
  estado text not null default 'confirmada' check (estado in ('confirmada', 'cancelada')),
  total numeric(14, 2) not null default 0,
  itens int not null default 0,
  unidades int not null default 0,
  criada_por uuid references auth.users (id) on delete set null,
  criada_em timestamptz not null default now(),
  cancelada_por uuid references auth.users (id) on delete set null,
  cancelada_em timestamptz,
  motivo_cancelamento text check (length(motivo_cancelamento) <= 300)
);
create index entradas_tenant on public.entradas (tenant_id, data desc);
create index entradas_loja on public.entradas (loja_id);
create index entradas_local on public.entradas (local_id);
create index entradas_criada_por on public.entradas (criada_por);
create index entradas_cancelada_por on public.entradas (cancelada_por);

create table public.entradas_itens (
  id bigint generated always as identity primary key,
  entrada_id uuid not null references public.entradas (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  variacao_id uuid not null references public.variacoes (id) on delete restrict,
  quantidade int not null check (quantidade > 0),
  custo_unitario numeric(12, 2) not null check (custo_unitario > 0),
  unique (entrada_id, variacao_id)
);
create index entradas_itens_variacao on public.entradas_itens (variacao_id);
create index entradas_itens_tenant on public.entradas_itens (tenant_id);
create index entradas_itens_loja on public.entradas_itens (loja_id);

create table public.contagens (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  local_id uuid not null references public.locais_estoque (id) on delete restrict,
  tipo text not null check (tipo in ('inicial', 'periodica')),
  -- Filtro da periódica: marca e tipo de produto. Na inicial, a origem (tela ou planilha).
  marca_id uuid references public.marcas (id) on delete set null,
  tipo_produto text check (tipo_produto in ('perfume', 'cosmetico', 'corpo', 'acessorio', 'outro')),
  origem text not null default 'tela' check (origem in ('tela', 'planilha')),
  arquivo text,
  estado text not null default 'aberta' check (estado in ('aberta', 'fechada', 'cancelada')),
  aberta_por uuid references auth.users (id) on delete set null,
  aberta_em timestamptz not null default now(),
  fechada_por uuid references auth.users (id) on delete set null,
  fechada_em timestamptz
);
create unique index contagens_uma_aberta on public.contagens (local_id) where estado = 'aberta';
create index contagens_tenant on public.contagens (tenant_id, aberta_em desc);
create index contagens_loja on public.contagens (loja_id);
create index contagens_marca on public.contagens (marca_id);
create index contagens_aberta_por on public.contagens (aberta_por);
create index contagens_fechada_por on public.contagens (fechada_por);

create table public.contagens_itens (
  contagem_id uuid not null references public.contagens (id) on delete cascade,
  variacao_id uuid not null references public.variacoes (id) on delete restrict,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  contado int not null default 0 check (contado >= 0),
  -- Preenchidos no fechamento.
  saldo_sistema int,
  custo numeric(12, 2),
  atualizado_em timestamptz not null default now(),
  primary key (contagem_id, variacao_id)
);
create index contagens_itens_variacao on public.contagens_itens (variacao_id);
create index contagens_itens_tenant on public.contagens_itens (tenant_id);
create index contagens_itens_loja on public.contagens_itens (loja_id);

create table public.perdas (
  id uuid primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  local_id uuid not null references public.locais_estoque (id) on delete restrict,
  variacao_id uuid not null references public.variacoes (id) on delete restrict,
  quantidade int not null check (quantidade > 0),
  motivo text not null check (motivo in ('estragou', 'quebrou', 'venceu', 'extraviou', 'outro')),
  observacao text check (length(observacao) <= 300),
  foto_path text,
  estado text not null default 'pendente' check (estado in ('pendente', 'aprovada', 'recusada')),
  registrada_por uuid references auth.users (id) on delete set null,
  registrada_em timestamptz not null default now(),
  decidida_por uuid references auth.users (id) on delete set null,
  decidida_em timestamptz,
  motivo_recusa text check (length(motivo_recusa) <= 300),
  constraint outro_com_observacao check (motivo <> 'outro' or length(trim(coalesce(observacao, ''))) > 0)
);
create index perdas_tenant_estado on public.perdas (tenant_id, estado, registrada_em desc);
create index perdas_loja on public.perdas (loja_id);
create index perdas_local on public.perdas (local_id);
create index perdas_variacao on public.perdas (variacao_id);
create index perdas_registrada_por on public.perdas (registrada_por);
create index perdas_decidida_por on public.perdas (decidida_por);

create table public.perdas_valores (
  perda_id uuid primary key references public.perdas (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  custo_unitario numeric(12, 2) not null,
  valor_total numeric(14, 2) not null,
  -- Mês do DRE: o da aprovação.
  competencia date not null
);
create index perdas_valores_tenant on public.perdas_valores (tenant_id, competencia);
create index perdas_valores_loja on public.perdas_valores (loja_id);

-- ---------------------------------------------------------------------------
-- Permissões de tabela: só leitura. A escrita é pelas funções abaixo.
-- ---------------------------------------------------------------------------

revoke all on public.locais_estoque, public.saldos, public.movimentos, public.variacoes_estoque,
  public.entradas, public.entradas_itens, public.contagens, public.contagens_itens,
  public.perdas, public.perdas_valores from anon, authenticated;

grant select on public.locais_estoque, public.saldos, public.movimentos, public.variacoes_estoque,
  public.entradas, public.entradas_itens, public.contagens, public.contagens_itens,
  public.perdas, public.perdas_valores to authenticated;

alter table public.locais_estoque enable row level security;
alter table public.saldos enable row level security;
alter table public.movimentos enable row level security;
alter table public.variacoes_estoque enable row level security;
alter table public.entradas enable row level security;
alter table public.entradas_itens enable row level security;
alter table public.contagens enable row level security;
alter table public.contagens_itens enable row level security;
alter table public.perdas enable row level security;
alter table public.perdas_valores enable row level security;

create policy "locais: membro lê" on public.locais_estoque
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()));

-- O caixa só vê o saldo do local que vende.
create policy "saldos: membro lê" on public.saldos
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and (
      (select plataforma.papel_atual()) in ('dono', 'gerente')
      or exists (select 1 from public.locais_estoque l where l.id = local_id and l.vende)
    )
  );

create policy "movimentos: dono e gerente leem" on public.movimentos
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

create policy "minimo: membro lê" on public.variacoes_estoque
  for select to authenticated
  using (tenant_id = (select plataforma.tenant_atual()));

create policy "entradas: dono e gerente leem" on public.entradas
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

create policy "entradas_itens: dono e gerente leem" on public.entradas_itens
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

create policy "contagens: membro lê" on public.contagens
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and ((select plataforma.papel_atual()) in ('dono', 'gerente') or estado = 'aberta')
  );

-- Na contagem aberta, saldo do sistema e custo ainda estão vazios: o caixa vê só o contado.
create policy "contagens_itens: membro lê" on public.contagens_itens
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and (
      (select plataforma.papel_atual()) in ('dono', 'gerente')
      or exists (select 1 from public.contagens c where c.id = contagem_id and c.estado = 'aberta')
    )
  );

create policy "perdas: dono e gerente leem todas, caixa as próprias" on public.perdas
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and ((select plataforma.papel_atual()) in ('dono', 'gerente') or registrada_por = (select auth.uid()))
  );

create policy "perdas_valores: dono e gerente leem" on public.perdas_valores
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

-- ---------------------------------------------------------------------------
-- Local padrão: lojas existentes e provisionamento de novas
-- ---------------------------------------------------------------------------

insert into public.locais_estoque (tenant_id, loja_id, nome, vende, padrao)
select l.tenant_id, l.id, 'Loja', true, true
from public.lojas l
where not exists (select 1 from public.locais_estoque e where e.loja_id = l.id);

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

  -- M3: todo estoque começa no local "Loja", que é o padrão e o que vende.
  insert into public.locais_estoque (tenant_id, loja_id, nome, vende, padrao)
  values (p_tenant, v_loja, 'Loja', true, true);

  perform plataforma.registrar(p_tenant, 'loja.criada', v_loja::text);
  return v_loja;
end;
$$;

-- ---------------------------------------------------------------------------
-- Núcleo: movimentar o saldo
-- ---------------------------------------------------------------------------

-- Confere o papel da sessão. Sem loja na sessão, ninguém passa.
create or replace function plataforma.exigir_papel(p_papeis text[], p_mensagem text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if plataforma.loja_atual() is null or not (plataforma.papel_atual() = any (p_papeis)) then
    raise exception '%', p_mensagem using errcode = '42501', hint = 'sem_permissao';
  end if;
end;
$$;
revoke all on function plataforma.exigir_papel(text[], text) from public, anon;
grant execute on function plataforma.exigir_papel(text[], text) to authenticated;

-- Nome legível da variação para mensagens: "Marca Nome 50 ml".
create or replace function plataforma.descrever_variacao(p_variacao uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select concat_ws(' ', m.nome, p.nome, v.nome)
  from public.variacoes v
  join public.produtos p on p.id = v.produto_id
  left join public.marcas m on m.id = p.marca_id
  where v.id = p_variacao
$$;
revoke all on function plataforma.descrever_variacao(uuid) from public, anon, authenticated;

-- Grava um movimento e atualiza o saldo, travando a variação para não atropelar
-- outro movimento simultâneo. Com p_custo_entrada, recalcula o custo médio antes.
-- Só as funções do banco chamam (não tem execute para authenticated).
create or replace function plataforma.movimentar(
  p_variacao uuid,
  p_local uuid,
  p_tipo text,
  p_quantidade int,
  p_origem_tipo text,
  p_origem_id uuid,
  p_observacao text default null,
  p_permite_negativo boolean default false,
  p_custo_entrada numeric default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_loja uuid := plataforma.loja_atual();
  v_total int;
  v_custo numeric;
  v_saldo int;
  v_novo int;
  v_local_nome text;
begin
  perform 1 from public.variacoes v where v.id = p_variacao and v.tenant_id = v_tenant for no key update;
  if not found then
    raise exception 'Produto não encontrado.' using errcode = 'P0001', hint = 'variacao_invalida';
  end if;
  select l.nome into v_local_nome from public.locais_estoque l
  where l.id = p_local and l.loja_id = v_loja and l.ativo;
  if v_local_nome is null then
    raise exception 'Local de estoque inválido ou inativo.' using errcode = 'P0001', hint = 'local_invalido';
  end if;

  -- Custo médio: (saldo total × custo atual + quantidade × custo da entrada) ÷ (saldo total + quantidade).
  if p_custo_entrada is not null and p_quantidade > 0 then
    select coalesce(sum(s.quantidade), 0) into v_total from public.saldos s where s.variacao_id = p_variacao;
    select c.custo into v_custo from public.variacoes_custo c where c.variacao_id = p_variacao;
    if v_custo is null or v_total <= 0 then
      v_custo := p_custo_entrada;
    else
      v_custo := round((v_total * v_custo + p_quantidade * p_custo_entrada) / (v_total + p_quantidade), 2);
    end if;
    insert into public.variacoes_custo (variacao_id, tenant_id, loja_id, custo)
    values (p_variacao, v_tenant, v_loja, v_custo)
    on conflict (variacao_id) do update set custo = excluded.custo
    where public.variacoes_custo.custo is distinct from excluded.custo;
  end if;

  insert into public.saldos (variacao_id, local_id, tenant_id, loja_id)
  values (p_variacao, p_local, v_tenant, v_loja)
  on conflict do nothing;
  select s.quantidade into v_saldo from public.saldos s
  where s.variacao_id = p_variacao and s.local_id = p_local
  for update;

  if p_quantidade = 0 and p_tipo <> 'contagem_inicial' then
    return v_saldo;
  end if;

  v_novo := v_saldo + p_quantidade;
  if v_novo < 0 and not p_permite_negativo then
    raise exception 'Saldo insuficiente de % em %: há % unidade(s).',
      plataforma.descrever_variacao(p_variacao), v_local_nome, v_saldo
      using errcode = 'P0001', hint = 'saldo_insuficiente', detail = v_saldo::text;
  end if;

  update public.saldos set quantidade = v_novo, atualizado_em = now()
  where variacao_id = p_variacao and local_id = p_local;

  insert into public.movimentos (
    tenant_id, loja_id, variacao_id, local_id, tipo, quantidade, custo_unitario, saldo_apos,
    origem_tipo, origem_id, observacao, quem
  )
  values (
    v_tenant, v_loja, p_variacao, p_local, p_tipo, p_quantidade,
    coalesce(p_custo_entrada, (select c.custo from public.variacoes_custo c where c.variacao_id = p_variacao)),
    v_novo, p_origem_tipo, p_origem_id, nullif(trim(coalesce(p_observacao, '')), ''), auth.uid()
  );
  return v_novo;
end;
$$;
revoke all on function plataforma.movimentar(uuid, uuid, text, int, text, uuid, text, boolean, numeric)
  from public, anon, authenticated;

-- Acha a variação ativa do tenant pelo EAN ou pelo código interno.
create or replace function plataforma.variacao_por_codigo(p_codigo text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select v.id
  from public.variacoes v
  where v.tenant_id = plataforma.tenant_atual()
    and v.ativo
    and (v.ean = regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g') or lower(v.codigo) = lower(trim(coalesce(p_codigo, ''))))
  order by (v.ean = regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g')) desc nulls last
  limit 1
$$;
revoke all on function plataforma.variacao_por_codigo(text) from public, anon, authenticated;

-- Local da loja da sessão, ativo. Sem p_local, devolve o padrão.
create or replace function plataforma.local_da_loja(p_local uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select l.id into v_id from public.locais_estoque l
  where l.loja_id = plataforma.loja_atual() and l.ativo
    and (l.id = p_local or (p_local is null and l.padrao));
  if v_id is null then
    raise exception 'Escolha um local de estoque ativo.' using errcode = 'P0001', hint = 'local_invalido';
  end if;
  return v_id;
end;
$$;
revoke all on function plataforma.local_da_loja(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Locais
-- ---------------------------------------------------------------------------

-- p: {id?, nome, vende, ativo}. Só o dono.
create or replace function public.salvar_local(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_loja uuid := plataforma.loja_atual();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_nome text := trim(coalesce(p ->> 'nome', ''));
  v_vende boolean := coalesce((p ->> 'vende')::boolean, false);
  v_ativo boolean := coalesce((p ->> 'ativo')::boolean, true);
  v_atual public.locais_estoque;
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono altera os locais de estoque.');
  if length(v_nome) not between 2 and 40 then
    raise exception 'O nome precisa ter de 2 a 40 caracteres.' using errcode = 'P0001', hint = 'nome_invalido';
  end if;
  if exists (
    select 1 from public.locais_estoque l
    where l.loja_id = v_loja and lower(l.nome) = lower(v_nome) and l.id is distinct from v_id
  ) then
    raise exception 'Já existe um local com este nome.' using errcode = 'P0001', hint = 'nome_duplicado';
  end if;
  if v_vende and not v_ativo then
    raise exception 'Um local inativo não pode vender.' using errcode = 'P0001', hint = 'vende_inativo';
  end if;

  if v_id is not null then
    select * into v_atual from public.locais_estoque l where l.id = v_id and l.loja_id = v_loja for update;
    if v_atual.id is null then
      raise exception 'Local não encontrado.' using errcode = 'P0001', hint = 'local_invalido';
    end if;
    if not v_ativo and v_atual.padrao then
      raise exception 'O local padrão não pode ser inativado.' using errcode = 'P0001', hint = 'local_padrao';
    end if;
    if not v_ativo and exists (select 1 from public.saldos s where s.local_id = v_id and s.quantidade <> 0) then
      raise exception 'Transfira ou ajuste o saldo antes de inativar o local.' using errcode = 'P0001', hint = 'local_com_saldo';
    end if;
    if v_atual.vende and not v_vende then
      raise exception 'A loja precisa de um local que vende. Marque outro local para vender.'
        using errcode = 'P0001', hint = 'sem_local_que_vende';
    end if;
  end if;

  -- No MVP só um local vende: marcar um tira a marca do anterior.
  if v_vende then
    update public.locais_estoque set vende = false where loja_id = v_loja and vende and id is distinct from v_id;
  end if;

  if v_id is null then
    insert into public.locais_estoque (tenant_id, loja_id, nome, vende, ativo)
    values (v_tenant, v_loja, v_nome, v_vende, v_ativo)
    returning id into v_id;
  else
    update public.locais_estoque set nome = v_nome, vende = v_vende, ativo = v_ativo where id = v_id;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Entrada de mercadoria
-- ---------------------------------------------------------------------------

-- p: {id, local_id, data, fornecedor, documento, observacao,
--     itens: [{variacao_id, quantidade, custo}]}
-- Erros de item levam o índice em detail ("indice"), para o app marcar a linha.
create or replace function public.registrar_entrada(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_loja uuid := plataforma.loja_atual();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_local uuid;
  v_data date;
  v_item jsonb;
  v_indice int := 0;
  v_variacao uuid;
  v_qtd int;
  v_custo numeric;
  v_total numeric := 0;
  v_unidades int := 0;
  v_itens int;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente registram entrada.');
  if v_id is null then
    raise exception 'Entrada sem identificador. Recarregue a página.' using errcode = 'P0001', hint = 'sem_id';
  end if;
  if exists (select 1 from public.entradas e where e.id = v_id) then
    raise exception 'Esta entrada já foi registrada.' using errcode = 'P0001', hint = 'entrada_duplicada';
  end if;
  v_local := plataforma.local_da_loja(nullif(p ->> 'local_id', '')::uuid);
  v_data := coalesce(nullif(p ->> 'data', '')::date, current_date);
  if v_data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'A data da entrada não pode ser futura.' using errcode = 'P0001', hint = 'data_futura';
  end if;
  v_itens := jsonb_array_length(coalesce(p -> 'itens', '[]'::jsonb));
  if v_itens = 0 then
    raise exception 'Adicione pelo menos um item.' using errcode = 'P0001', hint = 'sem_itens';
  end if;
  if v_itens > 500 then
    raise exception 'Uma entrada aceita até 500 itens.' using errcode = 'P0001', hint = 'itens_demais';
  end if;

  insert into public.entradas (id, tenant_id, loja_id, local_id, data, fornecedor, documento, observacao, criada_por)
  values (
    v_id, v_tenant, v_loja, v_local, v_data,
    nullif(trim(coalesce(p ->> 'fornecedor', '')), ''),
    nullif(trim(coalesce(p ->> 'documento', '')), ''),
    nullif(trim(coalesce(p ->> 'observacao', '')), ''),
    auth.uid()
  );

  for v_item in select * from jsonb_array_elements(p -> 'itens') loop
    v_variacao := nullif(v_item ->> 'variacao_id', '')::uuid;
    if not exists (
      select 1 from public.variacoes v where v.id = v_variacao and v.tenant_id = v_tenant and v.ativo
    ) then
      raise exception 'Produto inativo ou não encontrado.' using errcode = 'P0001', hint = 'variacao_invalida', detail = v_indice::text;
    end if;
    if exists (select 1 from public.entradas_itens i where i.entrada_id = v_id and i.variacao_id = v_variacao) then
      raise exception 'Produto repetido na entrada. Some as quantidades numa linha só.'
        using errcode = 'P0001', hint = 'item_repetido', detail = v_indice::text;
    end if;
    v_qtd := case when (v_item ->> 'quantidade') ~ '^\s*[0-9]{1,6}\s*$' then (v_item ->> 'quantidade')::int end;
    if v_qtd is null or v_qtd <= 0 then
      raise exception 'Quantidade inválida.' using errcode = 'P0001', hint = 'quantidade_invalida', detail = v_indice::text;
    end if;
    v_custo := plataforma.ler_numero(v_item ->> 'custo');
    if v_custo is null then
      select c.custo into v_custo from public.variacoes_custo c where c.variacao_id = v_variacao;
    end if;
    if v_custo is null or v_custo <= 0 then
      raise exception 'Informe o custo.' using errcode = 'P0001', hint = 'custo_obrigatorio', detail = v_indice::text;
    end if;
    v_custo := round(v_custo, 2);

    insert into public.entradas_itens (entrada_id, tenant_id, loja_id, variacao_id, quantidade, custo_unitario)
    values (v_id, v_tenant, v_loja, v_variacao, v_qtd, v_custo);
    perform plataforma.movimentar(v_variacao, v_local, 'entrada', v_qtd, 'entrada', v_id, null, false, v_custo);
    v_total := v_total + v_qtd * v_custo;
    v_unidades := v_unidades + v_qtd;
    v_indice := v_indice + 1;
  end loop;

  update public.entradas set total = v_total, itens = v_itens, unidades = v_unidades where id = v_id;
  return v_id;
end;
$$;

-- Cancela com os movimentos contrários. O custo médio não é recalculado para trás.
create or replace function public.cancelar_entrada(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entrada public.entradas;
  v_item record;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente cancelam entrada.');
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo do cancelamento.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  select * into v_entrada from public.entradas e
  where e.id = p_id and e.loja_id = plataforma.loja_atual() for update;
  if v_entrada.id is null then
    raise exception 'Entrada não encontrada.' using errcode = 'P0001', hint = 'entrada_invalida';
  end if;
  if v_entrada.estado <> 'confirmada' then
    raise exception 'Esta entrada já foi cancelada.' using errcode = 'P0001', hint = 'entrada_cancelada';
  end if;
  for v_item in select i.variacao_id, i.quantidade from public.entradas_itens i where i.entrada_id = p_id order by i.id loop
    perform plataforma.movimentar(v_item.variacao_id, v_entrada.local_id, 'cancelamento_entrada', -v_item.quantidade,
      'entrada', p_id, trim(p_motivo), false, null);
  end loop;
  update public.entradas
  set estado = 'cancelada', cancelada_por = auth.uid(), cancelada_em = now(), motivo_cancelamento = trim(p_motivo)
  where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Ajuste, transferência e estoque mínimo
-- ---------------------------------------------------------------------------

-- Informa a quantidade correta. Grava o movimento pela diferença.
create or replace function public.ajustar_estoque(p_variacao uuid, p_local uuid, p_quantidade int, p_motivo text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local uuid;
  v_saldo int;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente ajustam o estoque.');
  if p_quantidade is null or p_quantidade < 0 then
    raise exception 'Informe a quantidade correta, zero ou mais.' using errcode = 'P0001', hint = 'quantidade_invalida';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo do ajuste.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  v_local := plataforma.local_da_loja(p_local);
  -- Trava antes de ler o saldo, para a diferença valer mesmo com venda simultânea.
  perform plataforma.movimentar(p_variacao, v_local, 'ajuste', 0, 'ajuste', null);
  select s.quantidade into v_saldo from public.saldos s
  where s.variacao_id = p_variacao and s.local_id = v_local for update;
  if v_saldo = p_quantidade then
    raise exception 'O saldo já é %.', p_quantidade using errcode = 'P0001', hint = 'sem_diferenca';
  end if;
  return plataforma.movimentar(p_variacao, v_local, 'ajuste', p_quantidade - v_saldo, 'ajuste', null, trim(p_motivo), true);
end;
$$;

create or replace function public.transferir_estoque(p_variacao uuid, p_origem uuid, p_destino uuid, p_quantidade int)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_origem uuid;
  v_destino uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente transferem entre locais.');
  if p_quantidade is null or p_quantidade <= 0 then
    raise exception 'Informe uma quantidade maior que zero.' using errcode = 'P0001', hint = 'quantidade_invalida';
  end if;
  v_origem := plataforma.local_da_loja(p_origem);
  v_destino := plataforma.local_da_loja(p_destino);
  if v_origem = v_destino then
    raise exception 'Origem e destino precisam ser diferentes.' using errcode = 'P0001', hint = 'mesmo_local';
  end if;
  perform plataforma.movimentar(p_variacao, v_origem, 'transferencia', -p_quantidade, 'transferencia', v_id);
  perform plataforma.movimentar(p_variacao, v_destino, 'transferencia', p_quantidade, 'transferencia', v_id);
  return v_id;
end;
$$;

create or replace function public.definir_minimo(p_variacao uuid, p_minimo int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente definem o estoque mínimo.');
  if not exists (select 1 from public.variacoes v where v.id = p_variacao and v.tenant_id = plataforma.tenant_atual()) then
    raise exception 'Produto não encontrado.' using errcode = 'P0001', hint = 'variacao_invalida';
  end if;
  if p_minimo is null then
    delete from public.variacoes_estoque where variacao_id = p_variacao;
  elsif p_minimo < 0 then
    raise exception 'O mínimo não pode ser negativo.' using errcode = 'P0001', hint = 'minimo_invalido';
  else
    insert into public.variacoes_estoque (variacao_id, tenant_id, loja_id, minimo)
    values (p_variacao, plataforma.tenant_atual(), plataforma.loja_atual(), p_minimo)
    on conflict (variacao_id) do update set minimo = excluded.minimo, atualizado_em = now();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Contagem
-- ---------------------------------------------------------------------------

create or replace function public.abrir_contagem(p_local uuid, p_tipo text, p_marca uuid default null, p_tipo_produto text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local uuid;
  v_id uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente abrem contagem.');
  if p_tipo not in ('inicial', 'periodica') then
    raise exception 'Tipo de contagem inválido.' using errcode = 'P0001', hint = 'tipo_invalido';
  end if;
  v_local := plataforma.local_da_loja(p_local);
  if exists (select 1 from public.contagens c where c.local_id = v_local and c.estado = 'aberta') then
    raise exception 'Já existe uma contagem aberta neste local.' using errcode = 'P0001', hint = 'contagem_aberta';
  end if;
  if p_marca is not null and not exists (
    select 1 from public.marcas m where m.id = p_marca and m.tenant_id = plataforma.tenant_atual()
  ) then
    raise exception 'Marca não encontrada.' using errcode = 'P0001', hint = 'marca_invalida';
  end if;
  insert into public.contagens (tenant_id, loja_id, local_id, tipo, marca_id, tipo_produto, aberta_por)
  values (
    plataforma.tenant_atual(), plataforma.loja_atual(), v_local, p_tipo,
    case when p_tipo = 'periodica' then p_marca end,
    case when p_tipo = 'periodica' then nullif(p_tipo_produto, '') end,
    auth.uid()
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Leitura do leitor (código) ou escolha pelo nome (variação). Qualquer papel.
-- Devolve só o contado, nunca o saldo do sistema.
create or replace function public.registrar_leitura(
  p_contagem uuid,
  p_codigo text default null,
  p_variacao uuid default null,
  p_quantidade int default 1
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contagem public.contagens;
  v_variacao uuid;
  v_contado int;
  v_produto record;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para contar.');
  select * into v_contagem from public.contagens c
  where c.id = p_contagem and c.loja_id = plataforma.loja_atual();
  if v_contagem.id is null or v_contagem.estado <> 'aberta' then
    raise exception 'Esta contagem não está aberta.' using errcode = 'P0001', hint = 'contagem_fechada';
  end if;

  if p_variacao is not null then
    select v.id into v_variacao from public.variacoes v
    where v.id = p_variacao and v.tenant_id = plataforma.tenant_atual() and v.ativo;
  else
    v_variacao := plataforma.variacao_por_codigo(p_codigo);
  end if;
  if v_variacao is null then
    raise exception 'Código não encontrado no catálogo.' using errcode = 'P0001', hint = 'codigo_nao_encontrado';
  end if;

  select p.nome as produto, m.nome as marca, v.nome as variacao, p.marca_id, p.tipo
  into v_produto
  from public.variacoes v
  join public.produtos p on p.id = v.produto_id
  left join public.marcas m on m.id = p.marca_id
  where v.id = v_variacao;

  if (v_contagem.marca_id is not null and v_produto.marca_id is distinct from v_contagem.marca_id)
     or (v_contagem.tipo_produto is not null and v_produto.tipo <> v_contagem.tipo_produto) then
    raise exception 'Este produto não faz parte desta contagem.' using errcode = 'P0001', hint = 'fora_do_filtro';
  end if;
  if v_contagem.tipo = 'inicial' and exists (
    select 1 from public.movimentos mv
    where mv.variacao_id = v_variacao and mv.local_id = v_contagem.local_id and mv.tipo = 'contagem_inicial'
  ) then
    raise exception 'Este produto já teve contagem inicial neste local. Use uma contagem periódica ou um ajuste.'
      using errcode = 'P0001', hint = 'ja_contado';
  end if;

  insert into public.contagens_itens (contagem_id, variacao_id, tenant_id, loja_id, contado)
  values (p_contagem, v_variacao, v_contagem.tenant_id, v_contagem.loja_id, greatest(coalesce(p_quantidade, 1), 0))
  on conflict (contagem_id, variacao_id) do update
    set contado = greatest(public.contagens_itens.contado + coalesce(p_quantidade, 1), 0), atualizado_em = now()
  returning contado into v_contado;

  return jsonb_build_object(
    'variacao_id', v_variacao, 'produto', v_produto.produto, 'marca', v_produto.marca,
    'variacao', v_produto.variacao, 'contado', v_contado
  );
end;
$$;

create or replace function public.cancelar_contagem(p_contagem uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente cancelam contagem.');
  update public.contagens set estado = 'cancelada', fechada_por = auth.uid(), fechada_em = now()
  where id = p_contagem and loja_id = plataforma.loja_atual() and estado = 'aberta';
  if not found then
    raise exception 'Esta contagem não está aberta.' using errcode = 'P0001', hint = 'contagem_fechada';
  end if;
end;
$$;

-- Prévia (p_confirmar = false) ou fechamento. A diferença é contra o saldo de agora.
-- Periódica: tudo do filtro que não foi lido conta como zero.
-- Inicial: só os itens lidos entram, como movimento de contagem inicial.
create or replace function public.fechar_contagem(p_contagem uuid, p_confirmar boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.contagens;
  v_item record;
  v_itens jsonb := '[]'::jsonb;
  v_lidos int := 0;
  v_nao_lidos int := 0;
  v_iguais int := 0;
  v_falta numeric := 0;
  v_sobra numeric := 0;
  v_sem_custo int := 0;
  v_tipo_mov text;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente fecham contagem.');
  select * into v_c from public.contagens c
  where c.id = p_contagem and c.loja_id = plataforma.loja_atual()
  for update;
  if v_c.id is null or v_c.estado <> 'aberta' then
    raise exception 'Esta contagem não está aberta.' using errcode = 'P0001', hint = 'contagem_fechada';
  end if;
  v_tipo_mov := case when v_c.tipo = 'inicial' then 'contagem_inicial' else 'ajuste' end;

  -- Trava os saldos do local antes de comparar.
  perform 1 from public.saldos s where s.local_id = v_c.local_id for update;

  for v_item in
    with candidatos as (
      select i.variacao_id from public.contagens_itens i where i.contagem_id = p_contagem
      union
      select v.id
      from public.variacoes v
      join public.produtos p on p.id = v.produto_id
      left join public.saldos s on s.variacao_id = v.id and s.local_id = v_c.local_id
      where v_c.tipo = 'periodica'
        and v.tenant_id = v_c.tenant_id
        and (v.ativo or coalesce(s.quantidade, 0) <> 0)
        and (v_c.marca_id is null or p.marca_id = v_c.marca_id)
        and (v_c.tipo_produto is null or p.tipo = v_c.tipo_produto)
    )
    select
      c.variacao_id,
      concat_ws(' ', m.nome, p.nome) as produto,
      v.nome as variacao,
      coalesce(s.quantidade, 0) as sistema,
      i.contado,
      vc.custo
    from candidatos c
    join public.variacoes v on v.id = c.variacao_id
    join public.produtos p on p.id = v.produto_id
    left join public.marcas m on m.id = p.marca_id
    left join public.saldos s on s.variacao_id = c.variacao_id and s.local_id = v_c.local_id
    left join public.contagens_itens i on i.contagem_id = p_contagem and i.variacao_id = c.variacao_id
    left join public.variacoes_custo vc on vc.variacao_id = c.variacao_id
    order by produto, variacao
  loop
    if v_item.contado is null then
      v_nao_lidos := v_nao_lidos + 1;
    else
      v_lidos := v_lidos + 1;
    end if;
    if coalesce(v_item.contado, 0) = v_item.sistema and v_c.tipo = 'periodica' then
      v_iguais := v_iguais + 1;
    else
      if v_c.tipo = 'periodica' then
        if v_item.custo is null then
          v_sem_custo := v_sem_custo + 1;
        elsif coalesce(v_item.contado, 0) < v_item.sistema then
          v_falta := v_falta + (v_item.sistema - coalesce(v_item.contado, 0)) * v_item.custo;
        else
          v_sobra := v_sobra + (coalesce(v_item.contado, 0) - v_item.sistema) * v_item.custo;
        end if;
      end if;
      v_itens := v_itens || jsonb_build_object(
        'variacao_id', v_item.variacao_id, 'produto', v_item.produto, 'variacao', v_item.variacao,
        'sistema', v_item.sistema, 'contado', coalesce(v_item.contado, 0),
        'diferenca', coalesce(v_item.contado, 0) - v_item.sistema, 'lido', v_item.contado is not null,
        'custo', v_item.custo,
        'valor', case when v_item.custo is null then null
                      else (coalesce(v_item.contado, 0) - v_item.sistema) * v_item.custo end
      );
    end if;

    if p_confirmar and (v_item.contado is not null or coalesce(v_item.contado, 0) <> v_item.sistema) then
      insert into public.contagens_itens (contagem_id, variacao_id, tenant_id, loja_id, contado, saldo_sistema, custo)
      values (p_contagem, v_item.variacao_id, v_c.tenant_id, v_c.loja_id, coalesce(v_item.contado, 0), v_item.sistema, v_item.custo)
      on conflict (contagem_id, variacao_id) do update
        set saldo_sistema = excluded.saldo_sistema, custo = excluded.custo, atualizado_em = now();
    end if;
    if p_confirmar and (v_c.tipo = 'inicial' or coalesce(v_item.contado, 0) <> v_item.sistema) then
      perform plataforma.movimentar(
        v_item.variacao_id, v_c.local_id, v_tipo_mov, coalesce(v_item.contado, 0) - v_item.sistema,
        'contagem', p_contagem, null, true
      );
    end if;
  end loop;

  if p_confirmar then
    update public.contagens set estado = 'fechada', fechada_por = auth.uid(), fechada_em = now() where id = p_contagem;
  end if;

  return jsonb_build_object(
    'itens', v_itens, 'lidos', v_lidos, 'nao_lidos', v_nao_lidos, 'iguais', v_iguais,
    'valor_falta', v_falta, 'valor_sobra', v_sobra, 'sem_custo', v_sem_custo, 'fechada', p_confirmar
  );
end;
$$;

-- Contagem inicial por planilha. p_linhas: [{linha, codigo, quantidade, custo}], tudo texto.
-- Prévia com p_confirmar = false. Confirmado, cria uma contagem inicial já fechada.
create or replace function public.importar_contagem_inicial(
  p_local uuid,
  p_linhas jsonb,
  p_confirmar boolean,
  p_arquivo text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local uuid;
  v_linha jsonb;
  v_num int;
  v_codigo text;
  v_variacao uuid;
  v_qtd int;
  v_custo numeric;
  v_erros jsonb := '[]'::jsonb;
  v_validas jsonb := '[]'::jsonb;
  v_vistos uuid[] := '{}';
  v_contagem uuid;
  v_saldo int;
  v_unidades int := 0;
  v_mensagem text;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente importam a contagem inicial.');
  v_local := plataforma.local_da_loja(p_local);
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then
    raise exception 'O arquivo não tem linhas.' using errcode = 'P0001', hint = 'sem_linhas';
  end if;
  if jsonb_array_length(p_linhas) > 2000 then
    raise exception 'O arquivo tem mais de 2.000 linhas. Divida em partes.' using errcode = 'P0001', hint = 'linhas_demais';
  end if;

  for v_linha in select * from jsonb_array_elements(p_linhas) loop
    v_num := coalesce((v_linha ->> 'linha')::int, 0);
    v_codigo := trim(coalesce(v_linha ->> 'codigo', ''));
    v_mensagem := null;
    v_variacao := null;
    if v_codigo = '' then
      v_mensagem := 'Informe o EAN ou o código.';
    else
      v_variacao := plataforma.variacao_por_codigo(v_codigo);
      if v_variacao is null then
        v_mensagem := 'Código ' || v_codigo || ' não encontrado entre os produtos ativos.';
      elsif v_variacao = any (v_vistos) then
        v_mensagem := 'Produto repetido no arquivo.';
      elsif exists (
        select 1 from public.movimentos mv
        where mv.variacao_id = v_variacao and mv.local_id = v_local and mv.tipo = 'contagem_inicial'
      ) then
        v_mensagem := 'Já teve contagem inicial neste local. Use ajuste.';
      end if;
    end if;
    v_qtd := case when (v_linha ->> 'quantidade') ~ '^\s*[0-9]{1,6}\s*$' then (v_linha ->> 'quantidade')::int end;
    if v_mensagem is null and v_qtd is null then
      v_mensagem := 'Quantidade inválida. Use um número inteiro, zero ou mais.';
    end if;
    v_custo := plataforma.ler_numero(v_linha ->> 'custo');
    if v_mensagem is null and nullif(trim(coalesce(v_linha ->> 'custo', '')), '') is not null
       and (v_custo is null or v_custo <= 0) then
      v_mensagem := 'Custo inválido.';
    end if;

    if v_mensagem is not null then
      v_erros := v_erros || jsonb_build_object('linha', v_num, 'mensagem', v_mensagem);
    else
      v_vistos := array_append(v_vistos, v_variacao);
      v_validas := v_validas || jsonb_build_object('variacao_id', v_variacao, 'quantidade', v_qtd, 'custo', v_custo);
      v_unidades := v_unidades + v_qtd;
    end if;
  end loop;

  if p_confirmar and jsonb_array_length(v_validas) > 0 then
    insert into public.contagens (tenant_id, loja_id, local_id, tipo, origem, arquivo, estado, aberta_por, fechada_por, fechada_em)
    values (
      plataforma.tenant_atual(), plataforma.loja_atual(), v_local, 'inicial', 'planilha', left(p_arquivo, 200),
      'fechada', auth.uid(), auth.uid(), now()
    )
    returning id into v_contagem;

    for v_linha in select * from jsonb_array_elements(v_validas) loop
      v_variacao := (v_linha ->> 'variacao_id')::uuid;
      v_qtd := (v_linha ->> 'quantidade')::int;
      v_custo := (v_linha ->> 'custo')::numeric;
      -- Trava e lê o saldo atual: a contagem leva o saldo ao número contado.
      perform plataforma.movimentar(v_variacao, v_local, 'ajuste', 0, 'contagem', v_contagem);
      select s.quantidade into v_saldo from public.saldos s
      where s.variacao_id = v_variacao and s.local_id = v_local for update;
      -- Custo da planilha: entra na média como uma entrada das unidades a mais.
      if v_custo is not null then
        perform plataforma.movimentar(v_variacao, v_local, 'contagem_inicial', v_qtd - v_saldo,
          'contagem', v_contagem, null, true, case when v_qtd - v_saldo > 0 then v_custo end);
        if v_qtd - v_saldo <= 0 and not exists (select 1 from public.variacoes_custo c where c.variacao_id = v_variacao) then
          insert into public.variacoes_custo (variacao_id, tenant_id, loja_id, custo)
          values (v_variacao, plataforma.tenant_atual(), plataforma.loja_atual(), round(v_custo, 2));
        end if;
      else
        perform plataforma.movimentar(v_variacao, v_local, 'contagem_inicial', v_qtd - v_saldo,
          'contagem', v_contagem, null, true);
      end if;
      insert into public.contagens_itens (contagem_id, variacao_id, tenant_id, loja_id, contado, saldo_sistema, custo)
      values (v_contagem, v_variacao, plataforma.tenant_atual(), plataforma.loja_atual(), v_qtd, v_saldo,
        (select c.custo from public.variacoes_custo c where c.variacao_id = v_variacao));
    end loop;
  end if;

  return jsonb_build_object(
    'validas', jsonb_array_length(v_validas), 'unidades', v_unidades, 'erros', v_erros,
    'contagem_id', v_contagem
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Perdas
-- ---------------------------------------------------------------------------

-- p: {id, local_id, variacao_id, quantidade, motivo, observacao, foto_path}. Qualquer papel.
create or replace function public.registrar_perda(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_local uuid;
  v_variacao uuid := nullif(p ->> 'variacao_id', '')::uuid;
  v_qtd int;
  v_motivo text := p ->> 'motivo';
  v_obs text := nullif(trim(coalesce(p ->> 'observacao', '')), '');
  v_foto text := nullif(p ->> 'foto_path', '');
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para registrar perda.');
  if v_id is null then
    raise exception 'Perda sem identificador. Recarregue a página.' using errcode = 'P0001', hint = 'sem_id';
  end if;
  if exists (select 1 from public.perdas x where x.id = v_id) then
    raise exception 'Esta perda já foi registrada.' using errcode = 'P0001', hint = 'perda_duplicada';
  end if;
  v_local := plataforma.local_da_loja(nullif(p ->> 'local_id', '')::uuid);
  if not exists (select 1 from public.variacoes v where v.id = v_variacao and v.tenant_id = v_tenant) then
    raise exception 'Escolha o produto.' using errcode = 'P0001', hint = 'variacao_invalida';
  end if;
  v_qtd := case when (p ->> 'quantidade') ~ '^\s*[0-9]{1,6}\s*$' then (p ->> 'quantidade')::int end;
  if v_qtd is null or v_qtd <= 0 then
    raise exception 'Informe uma quantidade maior que zero.' using errcode = 'P0001', hint = 'quantidade_invalida';
  end if;
  if v_motivo is null or v_motivo not in ('estragou', 'quebrou', 'venceu', 'extraviou', 'outro') then
    raise exception 'Escolha o motivo.' using errcode = 'P0001', hint = 'motivo_invalido';
  end if;
  if v_motivo = 'outro' and v_obs is null then
    raise exception 'Descreva o que aconteceu.' using errcode = 'P0001', hint = 'observacao_obrigatoria';
  end if;
  if v_foto is not null and v_foto not like v_tenant::text || '/perda/' || v_id::text || '/%' then
    raise exception 'Foto inválida. Envie de novo.' using errcode = 'P0001', hint = 'foto_invalida';
  end if;
  insert into public.perdas (id, tenant_id, loja_id, local_id, variacao_id, quantidade, motivo, observacao, foto_path, registrada_por)
  values (v_id, v_tenant, plataforma.loja_atual(), v_local, v_variacao, v_qtd, v_motivo, left(v_obs, 300), v_foto, auth.uid());
  return v_id;
end;
$$;

create or replace function public.decidir_perda(p_id uuid, p_aprovar boolean, p_motivo_recusa text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perda public.perdas;
  v_custo numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente aprovam ou recusam perdas.');
  select * into v_perda from public.perdas x where x.id = p_id and x.loja_id = plataforma.loja_atual() for update;
  if v_perda.id is null then
    raise exception 'Perda não encontrada.' using errcode = 'P0001', hint = 'perda_invalida';
  end if;
  if v_perda.estado <> 'pendente' then
    raise exception 'Esta perda já foi decidida.' using errcode = 'P0001', hint = 'perda_decidida';
  end if;
  if v_perda.registrada_por = auth.uid() and plataforma.papel_atual() <> 'dono' then
    raise exception 'Quem registrou a perda não pode aprovar nem recusar. Peça ao dono ou a outro gerente.'
      using errcode = '42501', hint = 'propria_perda';
  end if;

  if not p_aprovar then
    if length(trim(coalesce(p_motivo_recusa, ''))) < 3 then
      raise exception 'Informe o motivo da recusa.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
    end if;
    update public.perdas
    set estado = 'recusada', decidida_por = auth.uid(), decidida_em = now(), motivo_recusa = left(trim(p_motivo_recusa), 300)
    where id = p_id;
    return;
  end if;

  select c.custo into v_custo from public.variacoes_custo c where c.variacao_id = v_perda.variacao_id;
  if v_custo is null then
    raise exception 'Cadastre o custo do produto antes de aprovar a perda.' using errcode = 'P0001', hint = 'sem_custo';
  end if;
  perform plataforma.movimentar(v_perda.variacao_id, v_perda.local_id, 'perda', -v_perda.quantidade, 'perda', p_id,
    v_perda.motivo, false);
  insert into public.perdas_valores (perda_id, tenant_id, loja_id, custo_unitario, valor_total, competencia)
  values (p_id, v_perda.tenant_id, v_perda.loja_id, v_custo, v_custo * v_perda.quantidade,
    date_trunc('month', now() at time zone 'America/Sao_Paulo')::date);
  update public.perdas set estado = 'aprovada', decidida_por = auth.uid(), decidida_em = now() where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leitura (security invoker: a RLS esconde custo e locais do caixa)
-- ---------------------------------------------------------------------------

-- Variações ativas para os seletores (entrada, perda, contagem). Código exato vem primeiro.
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
  where v.ativo and p.ativo and t.texto is not null
    and (p.busca like '%' || t.texto || '%' or v.ean = t.codigo or lower(v.codigo) = lower(t.codigo))
  order by exato desc, coalesce(m.nome, ''), p.nome, v.volume nulls last
  limit least(greatest(coalesce(p_limite, 10), 1), 30)
$$;

-- Lista do estoque, uma linha por variação, com o saldo de cada local visível.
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
    where (p_marca is null or p.marca_id = p_marca)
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

-- Números do topo da tela de estoque. O valor só sai para dono e gerente (custo pela RLS).
create or replace function public.resumo_estoque()
returns table (
  unidades bigint,
  valor numeric,
  sem_custo bigint,
  negativos bigint,
  abaixo_minimo bigint,
  perdas_pendentes bigint,
  contado boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with totais as (
    select s.variacao_id, sum(s.quantidade) as qtd from public.saldos s group by s.variacao_id
  )
  select
    coalesce((select sum(t.qtd) from totais t), 0),
    coalesce((select sum(t.qtd * c.custo) from totais t join public.variacoes_custo c on c.variacao_id = t.variacao_id where t.qtd > 0), 0),
    (select count(*) from totais t where t.qtd > 0 and not exists (select 1 from public.variacoes_custo c where c.variacao_id = t.variacao_id)),
    (select count(*) from public.saldos s where s.quantidade < 0),
    (select count(*) from public.variacoes_estoque e left join totais t on t.variacao_id = e.variacao_id
       join public.variacoes v on v.id = e.variacao_id
       where v.ativo and coalesce(t.qtd, 0) < e.minimo),
    (select count(*) from public.perdas x where x.estado = 'pendente'),
    exists (select 1 from public.movimentos mv where mv.tipo in ('contagem_inicial', 'entrada'))
      or exists (select 1 from public.saldos s where s.quantidade <> 0)
$$;

-- ---------------------------------------------------------------------------
-- Execução: authenticated chama as funções do app; anon nenhuma.
-- ---------------------------------------------------------------------------

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.salvar_local(jsonb)',
    'public.registrar_entrada(jsonb)',
    'public.cancelar_entrada(uuid, text)',
    'public.ajustar_estoque(uuid, uuid, int, text)',
    'public.transferir_estoque(uuid, uuid, uuid, int)',
    'public.definir_minimo(uuid, int)',
    'public.abrir_contagem(uuid, text, uuid, text)',
    'public.registrar_leitura(uuid, text, uuid, int)',
    'public.cancelar_contagem(uuid)',
    'public.fechar_contagem(uuid, boolean)',
    'public.importar_contagem_inicial(uuid, jsonb, boolean, text)',
    'public.registrar_perda(jsonb)',
    'public.decidir_perda(uuid, boolean, text)',
    'public.buscar_variacoes(text, int)',
    'public.buscar_estoque(text, uuid, text, text, int, int)',
    'public.resumo_estoque()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Checklist de ativação: o estoque contado vira aviso, sem bloquear.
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
  v_estoque boolean;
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
  select exists (select 1 from public.saldos s where s.tenant_id = v_tenant and s.quantidade <> 0)
    or exists (select 1 from public.movimentos mv where mv.tenant_id = v_tenant and mv.tipo = 'contagem_inicial')
    into v_estoque;
  return jsonb_build_object(
    'caixa', v_caixa,
    'forma_pagamento', v_forma,
    'produto', v_produto,
    'estoque_contado', v_estoque,
    'completo', v_caixa and v_forma and v_produto
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Fotos de perda: bucket privado. Caminho perdas/<tenant_id>/perda/<perda_id>/<arquivo>.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('perdas', 'perdas', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "perdas: membro lê foto" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'perdas'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
  );

-- Qualquer papel envia a foto ao registrar. Ninguém troca nem apaga pelo app.
create policy "perdas: membro envia foto" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'perdas'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (storage.foldername(name))[2] = 'perda'
  );
