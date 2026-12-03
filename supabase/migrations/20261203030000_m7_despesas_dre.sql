-- M7: despesas e DRE. Despesas pagas e a pagar, recorrentes, categorias com grupo
-- (despesa, compra de mercadoria, retirada do dono) e o DRE mensal pelo regime de caixa,
-- calculado na hora a partir do que o M3, o M4, o M6 e o M9 já gravam.
--
-- Modelo:
--   public.despesas              -> despesa paga ou conta a pagar
--   public.despesas_recorrentes  -> modelo que gera a conta do mês
--   categorias_despesa.grupo     -> despesa (entra no DRE), mercadoria (fora), retirada (abaixo do resultado)
--
-- Como nos outros módulos: o app só lê despesas; a escrita é por função do banco.

-- ---------------------------------------------------------------------------
-- Categorias
-- ---------------------------------------------------------------------------

alter table public.categorias_despesa add column grupo text not null default 'despesa'
  check (grupo in ('despesa', 'mercadoria', 'retirada'));

-- "Fornecedores" vira "Compra de mercadoria", fora do DRE (o custo entra pelo CMV).
update public.categorias_despesa c set nome = 'Compra de mercadoria', grupo = 'mercadoria'
where c.nome = 'Fornecedores'
  and not exists (select 1 from public.categorias_despesa o where o.loja_id = c.loja_id and o.nome = 'Compra de mercadoria');
insert into public.categorias_despesa (tenant_id, loja_id, nome, grupo)
select l.tenant_id, l.id, 'Retirada do dono', 'retirada'
from public.lojas l
where not exists (select 1 from public.categorias_despesa c where c.loja_id = l.id and c.nome = 'Retirada do dono');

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
    'Impostos e taxas', 'Tarifas de cartão', 'Embalagens',
    'Marketing', 'Manutenção', 'Outras despesas'
  ]) as n;

  -- M7: compra de mercadoria fica fora do DRE; retirada do dono vai abaixo do resultado.
  insert into public.categorias_despesa (tenant_id, loja_id, nome, grupo)
  values (p_tenant, v_loja, 'Compra de mercadoria', 'mercadoria'), (p_tenant, v_loja, 'Retirada do dono', 'retirada');

  insert into public.formas_pagamento (tenant_id, loja_id, nome, tipo, ativa)
  values
    (p_tenant, v_loja, 'Dinheiro', 'dinheiro', true),
    (p_tenant, v_loja, 'Pix', 'pix', true),
    (p_tenant, v_loja, 'Cartão de débito', 'debito', true),
    (p_tenant, v_loja, 'Cartão de crédito', 'credito', true),
    (p_tenant, v_loja, 'Fiado', 'fiado', false),
    (p_tenant, v_loja, 'Crédito da loja', 'credito_loja', true);

  -- M3: todo estoque começa no local "Loja", que é o padrão e o que vende.
  insert into public.locais_estoque (tenant_id, loja_id, nome, vende, padrao)
  values (p_tenant, v_loja, 'Loja', true, true);

  perform plataforma.registrar(p_tenant, 'loja.criada', v_loja::text);
  return v_loja;
end;
$$;


-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.despesas_recorrentes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  categoria_id uuid not null references public.categorias_despesa (id) on delete restrict,
  descricao text not null check (length(trim(descricao)) between 2 and 120),
  valor_previsto numeric(12, 2) not null check (valor_previsto > 0),
  dia_vencimento int not null check (dia_vencimento between 1 and 31),
  valor_fixo boolean not null default true,
  ativa boolean not null default true,
  ultimo_mes date,
  criada_por uuid references auth.users (id) on delete set null,
  criada_em timestamptz not null default now()
);
create index despesas_recorrentes_loja on public.despesas_recorrentes (loja_id);
create index despesas_recorrentes_tenant on public.despesas_recorrentes (tenant_id);
create index despesas_recorrentes_categoria on public.despesas_recorrentes (categoria_id);
create index despesas_recorrentes_criada_por on public.despesas_recorrentes (criada_por);

create table public.despesas (
  id uuid primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  categoria_id uuid not null references public.categorias_despesa (id) on delete restrict,
  descricao text not null check (length(trim(descricao)) between 2 and 120),
  valor_previsto numeric(12, 2) not null check (valor_previsto > 0),
  valor_pago numeric(12, 2) check (valor_pago > 0),
  vencimento date,
  data_pagamento date,
  forma_id uuid references public.formas_pagamento (id) on delete restrict,
  estado text not null check (estado in ('a_pagar', 'paga', 'cancelada')),
  recorrente_id uuid references public.despesas_recorrentes (id) on delete set null,
  mes_referencia date,
  sangria_id bigint references public.caixa_movimentos (id) on delete set null,
  comprovante_path text,
  observacao text check (length(observacao) <= 300),
  criada_por uuid references auth.users (id) on delete set null,
  paga_por uuid references auth.users (id) on delete set null,
  cancelada_por uuid references auth.users (id) on delete set null,
  cancelada_em timestamptz,
  motivo_cancelamento text check (length(motivo_cancelamento) <= 300),
  criada_em timestamptz not null default now(),
  constraint paga_completa check (estado <> 'paga' or (valor_pago is not null and data_pagamento is not null)),
  constraint a_pagar_com_vencimento check (estado <> 'a_pagar' or vencimento is not null)
);
create unique index despesas_recorrente_mes on public.despesas (recorrente_id, mes_referencia) where recorrente_id is not null;
create index despesas_loja_pagamento on public.despesas (loja_id, data_pagamento) where estado = 'paga';
create index despesas_loja_vencimento on public.despesas (loja_id, vencimento) where estado = 'a_pagar';
create index despesas_tenant on public.despesas (tenant_id);
create index despesas_categoria on public.despesas (categoria_id);
create index despesas_forma on public.despesas (forma_id);
create index despesas_sangria on public.despesas (sangria_id);
create index despesas_criada_por on public.despesas (criada_por);
create index despesas_paga_por on public.despesas (paga_por);
create index despesas_cancelada_por on public.despesas (cancelada_por);

revoke all on public.despesas, public.despesas_recorrentes from anon, authenticated;
grant select on public.despesas, public.despesas_recorrentes to authenticated;
alter table public.despesas enable row level security;
alter table public.despesas_recorrentes enable row level security;

create policy "despesas: dono e gerente leem" on public.despesas
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));
create policy "recorrentes: dono e gerente leem" on public.despesas_recorrentes
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

-- ---------------------------------------------------------------------------
-- Despesas
-- ---------------------------------------------------------------------------

-- Registra a sangria de uma despesa paga com o dinheiro da gaveta.
create or replace function plataforma.sangria_de_despesa(p_valor numeric, p_descricao text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caixa uuid := plataforma.caixa_aberto();
  v_dinheiro numeric;
  v_id bigint;
begin
  if v_caixa is null then
    raise exception 'Abra o caixa para tirar o dinheiro da gaveta.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  v_dinheiro := (plataforma.esperado_caixa(v_caixa) ->> 'dinheiro')::numeric;
  if p_valor > v_dinheiro then
    raise exception 'O caixa não tem esse dinheiro (há %).', plataforma.brl(v_dinheiro) using errcode = 'P0001', hint = 'sangria_maior';
  end if;
  insert into public.caixa_movimentos (tenant_id, loja_id, caixa_id, tipo, valor, motivo, quem)
  values (plataforma.tenant_atual(), plataforma.loja_atual(), v_caixa, 'sangria', p_valor, left('Despesa: ' || p_descricao, 200), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function plataforma.sangria_de_despesa(numeric, text) from public, anon, authenticated;

-- p: {id, categoria_id, descricao, valor, observacao, comprovante_path,
--     paga: bool, data_pagamento, forma_id, saiu_do_caixa: bool, vencimento}
-- Nova despesa (paga ou a pagar) ou edição de uma conta ainda a pagar.
create or replace function public.salvar_despesa(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_loja uuid := plataforma.loja_atual();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_atual public.despesas;
  v_valor numeric := plataforma.ler_numero(p ->> 'valor');
  v_descricao text := trim(coalesce(p ->> 'descricao', ''));
  v_paga boolean := coalesce((p ->> 'paga')::boolean, false);
  v_data date := nullif(p ->> 'data_pagamento', '')::date;
  v_vencimento date := nullif(p ->> 'vencimento', '')::date;
  v_forma_id uuid;
  v_forma_tipo text;
  v_sangria bigint;
  v_foto text := nullif(p ->> 'comprovante_path', '');
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente lançam despesas.');
  if v_id is null then
    raise exception 'Despesa sem identificador. Recarregue a página.' using errcode = 'P0001', hint = 'sem_id';
  end if;
  if not exists (select 1 from public.categorias_despesa c where c.id = nullif(p ->> 'categoria_id', '')::uuid and c.loja_id = v_loja) then
    raise exception 'Escolha a categoria.' using errcode = 'P0001', hint = 'categoria_invalida';
  end if;
  if length(v_descricao) not between 2 and 120 then
    raise exception 'Descreva a despesa.' using errcode = 'P0001', hint = 'descricao_invalida';
  end if;
  if v_valor is null or v_valor <= 0 then
    raise exception 'Informe um valor maior que zero.' using errcode = 'P0001', hint = 'valor_invalido';
  end if;
  if v_foto is not null and v_foto not like v_tenant::text || '/despesa/' || v_id::text || '/%' then
    raise exception 'Comprovante inválido. Envie de novo.' using errcode = 'P0001', hint = 'foto_invalida';
  end if;

  select * into v_atual from public.despesas d where d.id = v_id for update;
  if found then
    if v_atual.loja_id <> v_loja then
      raise exception 'Despesa não encontrada.' using errcode = 'P0001', hint = 'despesa_invalida';
    end if;
    if v_atual.estado <> 'a_pagar' then
      raise exception 'Despesa paga ou cancelada não se edita. O dono pode cancelar.' using errcode = 'P0001', hint = 'despesa_fechada';
    end if;
    if v_vencimento is null then
      raise exception 'Informe o vencimento.' using errcode = 'P0001', hint = 'vencimento_invalido';
    end if;
    update public.despesas set categoria_id = (p ->> 'categoria_id')::uuid, descricao = v_descricao, valor_previsto = round(v_valor, 2),
      vencimento = v_vencimento, observacao = nullif(left(trim(coalesce(p ->> 'observacao', '')), 300), ''),
      comprovante_path = coalesce(v_foto, comprovante_path)
    where id = v_id;
    return v_id;
  end if;

  if v_paga then
    if v_data is null or v_data > (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'Informe a data do pagamento, hoje ou antes.' using errcode = 'P0001', hint = 'data_invalida';
    end if;
    select f.id, f.tipo into v_forma_id, v_forma_tipo from public.formas_pagamento f
    where f.id = nullif(p ->> 'forma_id', '')::uuid and f.loja_id = v_loja and f.tipo not in ('fiado', 'credito_loja');
    if v_forma_id is null then
      raise exception 'Escolha como foi pago.' using errcode = 'P0001', hint = 'forma_invalida';
    end if;
    if coalesce((p ->> 'saiu_do_caixa')::boolean, false) then
      if v_forma_tipo <> 'dinheiro' then
        raise exception 'Só sai do caixa o que foi pago em dinheiro.' using errcode = 'P0001', hint = 'forma_invalida';
      end if;
      v_sangria := plataforma.sangria_de_despesa(round(v_valor, 2), v_descricao);
    end if;
  elsif v_vencimento is null then
    raise exception 'Informe o vencimento.' using errcode = 'P0001', hint = 'vencimento_invalido';
  end if;

  insert into public.despesas (id, tenant_id, loja_id, categoria_id, descricao, valor_previsto, valor_pago, vencimento,
    data_pagamento, forma_id, estado, sangria_id, comprovante_path, observacao, criada_por, paga_por)
  values (v_id, v_tenant, v_loja, (p ->> 'categoria_id')::uuid, v_descricao, round(v_valor, 2),
    case when v_paga then round(v_valor, 2) end, coalesce(v_vencimento, v_data),
    case when v_paga then v_data end, case when v_paga then v_forma_id end,
    case when v_paga then 'paga' else 'a_pagar' end, v_sangria, v_foto,
    nullif(left(trim(coalesce(p ->> 'observacao', '')), 300), ''), auth.uid(), case when v_paga then auth.uid() end);
  return v_id;
end;
$$;

-- Baixa de uma conta a pagar, com o valor pago de fato.
create or replace function public.pagar_despesa(p_id uuid, p_valor numeric, p_data date, p_forma uuid, p_saiu_do_caixa boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_desp public.despesas;
  v_tipo text;
  v_sangria bigint;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente pagam despesas.');
  select * into v_desp from public.despesas d where d.id = p_id and d.loja_id = plataforma.loja_atual() for update;
  if not found or v_desp.estado <> 'a_pagar' then
    raise exception 'Esta conta não está a pagar.' using errcode = 'P0001', hint = 'despesa_fechada';
  end if;
  if p_valor is null or p_valor <= 0 then
    raise exception 'Informe o valor pago.' using errcode = 'P0001', hint = 'valor_invalido';
  end if;
  if p_data is null or p_data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Informe a data do pagamento, hoje ou antes.' using errcode = 'P0001', hint = 'data_invalida';
  end if;
  select f.tipo into v_tipo from public.formas_pagamento f
  where f.id = p_forma and f.loja_id = v_desp.loja_id and f.tipo not in ('fiado', 'credito_loja');
  if v_tipo is null then
    raise exception 'Escolha como foi pago.' using errcode = 'P0001', hint = 'forma_invalida';
  end if;
  if coalesce(p_saiu_do_caixa, false) then
    if v_tipo <> 'dinheiro' then
      raise exception 'Só sai do caixa o que foi pago em dinheiro.' using errcode = 'P0001', hint = 'forma_invalida';
    end if;
    v_sangria := plataforma.sangria_de_despesa(round(p_valor, 2), v_desp.descricao);
  end if;
  update public.despesas set estado = 'paga', valor_pago = round(p_valor, 2), data_pagamento = p_data, forma_id = p_forma,
    sangria_id = v_sangria, paga_por = auth.uid()
  where id = p_id;
end;
$$;

-- Cancela uma despesa (a pagar ou paga). Só o dono, com motivo.
create or replace function public.cancelar_despesa(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono cancela despesas.');
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo do cancelamento.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  update public.despesas set estado = 'cancelada', cancelada_por = auth.uid(), cancelada_em = now(),
    motivo_cancelamento = left(trim(p_motivo), 300)
  where id = p_id and loja_id = plataforma.loja_atual() and estado <> 'cancelada';
  if not found then
    raise exception 'Despesa não encontrada ou já cancelada.' using errcode = 'P0001', hint = 'despesa_invalida';
  end if;
end;
$$;

-- Gera as contas do mês das recorrentes ativas. Pode ser chamada várias vezes: gera uma vez só.
create or replace function public.gerar_recorrentes()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mes date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_r public.despesas_recorrentes;
  v_n int := 0;
begin
  if plataforma.papel_atual() not in ('dono', 'gerente') or plataforma.loja_atual() is null then
    return 0;
  end if;
  for v_r in
    select * from public.despesas_recorrentes r
    where r.loja_id = plataforma.loja_atual() and r.ativa and (r.ultimo_mes is null or r.ultimo_mes < v_mes)
    for update
  loop
    insert into public.despesas (id, tenant_id, loja_id, categoria_id, descricao, valor_previsto, vencimento, estado,
      recorrente_id, mes_referencia, criada_por)
    values (gen_random_uuid(), v_r.tenant_id, v_r.loja_id, v_r.categoria_id, v_r.descricao, v_r.valor_previsto,
      least(v_mes + (v_r.dia_vencimento - 1), (v_mes + interval '1 month' - interval '1 day')::date), 'a_pagar',
      v_r.id, v_mes, v_r.criada_por)
    on conflict do nothing;
    update public.despesas_recorrentes set ultimo_mes = v_mes where id = v_r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- p: {id?, categoria_id, descricao, valor, dia_vencimento, valor_fixo, ativa}
create or replace function public.salvar_recorrente(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_valor numeric := plataforma.ler_numero(p ->> 'valor');
  v_dia int := case when (p ->> 'dia_vencimento') ~ '^\s*[0-9]{1,2}\s*$' then (p ->> 'dia_vencimento')::int end;
  v_descricao text := trim(coalesce(p ->> 'descricao', ''));
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente cadastram despesas recorrentes.');
  if not exists (select 1 from public.categorias_despesa c where c.id = nullif(p ->> 'categoria_id', '')::uuid and c.loja_id = plataforma.loja_atual()) then
    raise exception 'Escolha a categoria.' using errcode = 'P0001', hint = 'categoria_invalida';
  end if;
  if length(v_descricao) not between 2 and 120 then
    raise exception 'Descreva a despesa.' using errcode = 'P0001', hint = 'descricao_invalida';
  end if;
  if v_valor is null or v_valor <= 0 then
    raise exception 'Informe o valor previsto.' using errcode = 'P0001', hint = 'valor_invalido';
  end if;
  if v_dia is null or v_dia not between 1 and 31 then
    raise exception 'O dia do vencimento vai de 1 a 31.' using errcode = 'P0001', hint = 'dia_invalido';
  end if;
  if v_id is null then
    insert into public.despesas_recorrentes (tenant_id, loja_id, categoria_id, descricao, valor_previsto, dia_vencimento, valor_fixo, criada_por)
    values (plataforma.tenant_atual(), plataforma.loja_atual(), (p ->> 'categoria_id')::uuid, v_descricao, round(v_valor, 2), v_dia,
      coalesce((p ->> 'valor_fixo')::boolean, true), auth.uid())
    returning id into v_id;
  else
    update public.despesas_recorrentes set categoria_id = (p ->> 'categoria_id')::uuid, descricao = v_descricao,
      valor_previsto = round(v_valor, 2), dia_vencimento = v_dia, valor_fixo = coalesce((p ->> 'valor_fixo')::boolean, true),
      ativa = coalesce((p ->> 'ativa')::boolean, true)
    where id = v_id and loja_id = plataforma.loja_atual();
    if not found then
      raise exception 'Recorrente não encontrada.' using errcode = 'P0001', hint = 'recorrente_invalida';
    end if;
  end if;
  perform public.gerar_recorrentes();
  return v_id;
end;
$$;

-- p: {id?, nome, grupo, ativa}
create or replace function public.salvar_categoria(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_nome text := trim(coalesce(p ->> 'nome', ''));
  v_grupo text := coalesce(nullif(p ->> 'grupo', ''), 'despesa');
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente editam categorias.');
  if length(v_nome) not between 2 and 60 then
    raise exception 'O nome precisa ter de 2 a 60 caracteres.' using errcode = 'P0001', hint = 'nome_invalido';
  end if;
  if v_grupo not in ('despesa', 'mercadoria', 'retirada') then
    raise exception 'Grupo inválido.' using errcode = 'P0001', hint = 'grupo_invalido';
  end if;
  if exists (select 1 from public.categorias_despesa c where c.loja_id = plataforma.loja_atual() and c.nome = v_nome and c.id is distinct from v_id) then
    raise exception 'Já existe uma categoria com este nome.' using errcode = 'P0001', hint = 'nome_duplicado';
  end if;
  if v_id is null then
    insert into public.categorias_despesa (tenant_id, loja_id, nome, grupo)
    values (plataforma.tenant_atual(), plataforma.loja_atual(), v_nome, v_grupo)
    returning id into v_id;
  else
    update public.categorias_despesa set nome = v_nome, grupo = v_grupo, ativa = coalesce((p ->> 'ativa')::boolean, true)
    where id = v_id and loja_id = plataforma.loja_atual();
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- DRE
-- ---------------------------------------------------------------------------

-- DRE de um mês pelo regime de caixa. Valores em reais; despesas por categoria.
create or replace function plataforma.calcular_dre(p_loja uuid, p_mes date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ini timestamptz;
  v_fim timestamptz;
  v_mes date := date_trunc('month', p_mes)::date;
  v_receita numeric;
  v_fiado_recebido numeric;
  v_devolucoes numeric;
  v_cmv_vendas numeric;
  v_cmv_devolvido numeric;
  v_taxas numeric;
  v_comissoes numeric;
  v_perdas numeric;
  v_diferenca numeric;
  v_vendas int;
  v_total_vendas numeric;
  v_sem_custo int;
  v_despesas jsonb;
  v_total_despesas numeric;
  v_retiradas numeric;
  v_mercadoria numeric;
  v_liquida numeric;
  v_bruto numeric;
  v_resultado numeric;
begin
  select l.inicio, l.fim into v_ini, v_fim from plataforma.limites_mes(v_mes) l;

  -- Receita: pagamentos das vendas do mês (sem a parte fiado, menos o troco) e fiado recebido no mês.
  select coalesce(sum(vp.valor), 0) into v_receita
  from public.vendas_pagamentos vp join public.vendas v on v.id = vp.venda_id
  where v.loja_id = p_loja and v.estado = 'concluida' and vp.tipo <> 'fiado' and v.criada_em >= v_ini and v.criada_em < v_fim;
  v_receita := v_receita - coalesce((
    select sum(v.troco) from public.vendas v
    where v.loja_id = p_loja and v.estado = 'concluida' and v.criada_em >= v_ini and v.criada_em < v_fim), 0);
  select coalesce(sum(fr.valor), 0) into v_fiado_recebido
  from public.fiados_recebimentos fr where fr.loja_id = p_loja and fr.quando >= v_ini and fr.quando < v_fim;

  select coalesce(sum(d.valor_credito + d.valor_reembolsado), 0) into v_devolucoes
  from public.devolucoes d where d.loja_id = p_loja and d.registrada_em >= v_ini and d.registrada_em < v_fim;

  select coalesce(sum(i.quantidade * coalesce(c.custo_unitario, 0)), 0), count(*) filter (where c.custo_unitario is null)::int
  into v_cmv_vendas, v_sem_custo
  from public.vendas_itens i
  join public.vendas v on v.id = i.venda_id
  left join public.vendas_itens_custo c on c.item_id = i.id
  where v.loja_id = p_loja and v.estado = 'concluida' and v.criada_em >= v_ini and v.criada_em < v_fim;
  select coalesce(sum(di.quantidade * coalesce(di.custo_unitario, 0)), 0) into v_cmv_devolvido
  from public.devolucoes_itens di join public.devolucoes d on d.id = di.devolucao_id
  where d.loja_id = p_loja and di.estado = 'lacrado' and d.registrada_em >= v_ini and d.registrada_em < v_fim;

  select coalesce(sum(round(vp.valor * vp.taxa / 100, 2)), 0) into v_taxas
  from public.vendas_pagamentos vp join public.vendas v on v.id = vp.venda_id
  where v.loja_id = p_loja and v.estado = 'concluida' and vp.tipo <> 'fiado' and v.criada_em >= v_ini and v.criada_em < v_fim;
  v_taxas := v_taxas + coalesce((
    select sum(round(fr.valor * fr.taxa / 100, 2)) from public.fiados_recebimentos fr
    where fr.loja_id = p_loja and fr.quando >= v_ini and fr.quando < v_fim), 0);

  select coalesce(sum(cv.comissao), 0) into v_comissoes
  from public.comissoes_vendedores cv
  where cv.loja_id = p_loja and cv.pago_em >= v_mes and cv.pago_em < (v_mes + interval '1 month')::date;

  select coalesce(sum(pv.valor_total), 0) into v_perdas
  from public.perdas_valores pv where pv.loja_id = p_loja and pv.competencia = v_mes;

  -- Diferença de estoque: falta (quantidade negativa) soma ao custo; sobra abate.
  select coalesce(sum(-m.quantidade * coalesce(m.custo_unitario, 0)), 0) into v_diferenca
  from public.movimentos m
  where m.loja_id = p_loja and m.tipo = 'ajuste' and m.quando >= v_ini and m.quando < v_fim;

  select count(*), coalesce(sum(v.total), 0) into v_vendas, v_total_vendas
  from public.vendas v where v.loja_id = p_loja and v.estado = 'concluida' and v.criada_em >= v_ini and v.criada_em < v_fim;

  select coalesce(jsonb_agg(jsonb_build_object('categoria_id', x.id, 'categoria', x.nome, 'valor', x.valor) order by x.valor desc), '[]'::jsonb),
    coalesce(sum(x.valor), 0)
  into v_despesas, v_total_despesas
  from (
    select c.id, c.nome, sum(d.valor_pago) as valor
    from public.despesas d join public.categorias_despesa c on c.id = d.categoria_id
    where d.loja_id = p_loja and d.estado = 'paga' and c.grupo = 'despesa'
      and d.data_pagamento >= v_mes and d.data_pagamento < (v_mes + interval '1 month')::date
    group by c.id, c.nome
  ) x;
  select coalesce(sum(case when c.grupo = 'retirada' then d.valor_pago end), 0),
    coalesce(sum(case when c.grupo = 'mercadoria' then d.valor_pago end), 0)
  into v_retiradas, v_mercadoria
  from public.despesas d join public.categorias_despesa c on c.id = d.categoria_id
  where d.loja_id = p_loja and d.estado = 'paga' and d.data_pagamento >= v_mes and d.data_pagamento < (v_mes + interval '1 month')::date;

  v_liquida := v_receita + v_fiado_recebido - v_devolucoes;
  v_bruto := v_liquida - (v_cmv_vendas - v_cmv_devolvido);
  v_resultado := v_bruto - v_taxas - v_comissoes - v_perdas - v_diferenca - v_total_despesas;

  return jsonb_build_object(
    'mes', v_mes,
    'receita_vendas', v_receita + v_fiado_recebido,
    'fiado_recebido', v_fiado_recebido,
    'devolucoes', v_devolucoes,
    'receita_liquida', v_liquida,
    'cmv', v_cmv_vendas - v_cmv_devolvido,
    'lucro_bruto', v_bruto,
    'taxas', v_taxas,
    'comissoes', v_comissoes,
    'perdas', v_perdas,
    'diferenca_estoque', v_diferenca,
    'despesas', v_despesas,
    'total_despesas', v_total_despesas,
    'resultado', v_resultado,
    'retiradas', v_retiradas,
    'resultado_apos_retiradas', v_resultado - v_retiradas,
    'compra_mercadoria', v_mercadoria,
    'vendas', v_vendas,
    'ticket_medio', case when v_vendas > 0 then round(v_total_vendas / v_vendas, 2) else 0 end,
    'itens_sem_custo', v_sem_custo
  );
end;
$$;
revoke all on function plataforma.calcular_dre(uuid, date) from public, anon, authenticated;

-- DRE do mês e do mês anterior, para a tela. Só dono e gerente.
create or replace function public.dre(p_mes date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mes date := date_trunc('month', p_mes)::date;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O DRE é de dono e gerente.');
  return jsonb_build_object(
    'atual', plataforma.calcular_dre(plataforma.loja_atual(), v_mes),
    'anterior', plataforma.calcular_dre(plataforma.loja_atual(), (v_mes - interval '1 month')::date)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Comprovantes: bucket privado. Caminho despesas/<tenant_id>/despesa/<id>/<arquivo>.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('despesas', 'despesas', false, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "despesas: dono e gerente leem comprovante" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'despesas'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
create policy "despesas: dono e gerente enviam comprovante" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'despesas'
    and (storage.foldername(name))[1] = (select plataforma.tenant_atual())::text
    and (storage.foldername(name))[2] = 'despesa'
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.salvar_despesa(jsonb)',
    'public.pagar_despesa(uuid, numeric, date, uuid, boolean)',
    'public.cancelar_despesa(uuid, text)',
    'public.gerar_recorrentes()',
    'public.salvar_recorrente(jsonb)',
    'public.salvar_categoria(jsonb)',
    'public.dre(date)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
