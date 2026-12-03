-- M4: controle de fiado. Tela própria com totais, faixas de atraso, cobrança pelo WhatsApp,
-- mudança de vencimento e perdão. Especificação em docs/modulos/m4-fiado.md.
--
--   public.fiados               -> ganha o estado "perdoado" e os dados do perdão
--   public.fiados_vencimentos   -> histórico de mudança de vencimento
--   public.fiados_cobrancas     -> quem usou o botão "Cobrar" e quando (sem a mensagem)
--
-- A devolução (M9) passa a abater também o fiado perdoado, para o valor nunca pago não virar
-- crédito ou reembolso. O DRE ganha a linha informativa "fiado perdoado", fora do resultado.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

alter table public.fiados drop constraint fiados_estado_check;
alter table public.fiados add constraint fiados_estado_check
  check (estado in ('aberto', 'recebido', 'cancelado', 'perdoado'));
alter table public.fiados
  add column perdoado_em timestamptz,
  add column perdoado_por uuid references auth.users (id) on delete set null,
  add column motivo_perdao text check (motivo_perdao is null or length(motivo_perdao) <= 300),
  add column valor_perdoado numeric(12, 2) check (valor_perdoado is null or valor_perdoado >= 0);
create index fiados_loja_estado on public.fiados (loja_id, estado, vencimento);
create index fiados_perdoado on public.fiados (loja_id, perdoado_em) where perdoado_em is not null;
create index fiados_perdoado_por on public.fiados (perdoado_por);

create table public.fiados_vencimentos (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  fiado_id uuid not null references public.fiados (id) on delete cascade,
  vencimento_antigo date not null,
  vencimento_novo date not null,
  motivo text not null check (length(trim(motivo)) between 3 and 300),
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index fiados_vencimentos_fiado on public.fiados_vencimentos (fiado_id);
create index fiados_vencimentos_tenant on public.fiados_vencimentos (tenant_id);
create index fiados_vencimentos_loja on public.fiados_vencimentos (loja_id);
create index fiados_vencimentos_quem on public.fiados_vencimentos (quem);

create table public.fiados_cobrancas (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  fiados uuid[] not null,
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index fiados_cobrancas_cliente on public.fiados_cobrancas (cliente_id, quando desc);
create index fiados_cobrancas_fiados on public.fiados_cobrancas using gin (fiados);
create index fiados_cobrancas_tenant on public.fiados_cobrancas (tenant_id);
create index fiados_cobrancas_loja on public.fiados_cobrancas (loja_id);
create index fiados_cobrancas_quem on public.fiados_cobrancas (quem);

revoke all on public.fiados_vencimentos, public.fiados_cobrancas from anon, authenticated;
grant select on public.fiados_vencimentos, public.fiados_cobrancas to authenticated;

alter table public.fiados_vencimentos enable row level security;
alter table public.fiados_cobrancas enable row level security;

create policy "fiados_vencimentos: membro lê" on public.fiados_vencimentos
  for select to authenticated using (loja_id = (select plataforma.loja_atual()));
create policy "fiados_cobrancas: membro lê" on public.fiados_cobrancas
  for select to authenticated using (loja_id = (select plataforma.loja_atual()));

-- ---------------------------------------------------------------------------
-- Leitura da tela
-- ---------------------------------------------------------------------------

-- Fiados em aberto da loja, com cliente, venda, atraso e última cobrança.
-- Função porque o caixa não lê pelo RLS as vendas de caixas já fechados.
create or replace function public.lista_fiados()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver o fiado.');
  v_loja := plataforma.loja_atual();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', f.id,
      'cliente_id', c.id,
      'cliente', c.nome,
      'telefone', c.telefone,
      'venda_id', v.id,
      'numero', v.numero,
      'venda_em', v.criada_em,
      'vencimento', f.vencimento,
      'valor', f.valor,
      'recebido', f.recebido,
      'aberto', f.valor - f.recebido,
      'dias', v_hoje - f.vencimento,
      'cobrado_em', (select max(fc.quando) from public.fiados_cobrancas fc where fc.loja_id = v_loja and f.id = any (fc.fiados))
    ) order by f.vencimento, f.criado_em)
    from public.fiados f
    join public.clientes c on c.id = f.cliente_id
    join public.vendas v on v.id = f.venda_id
    where f.loja_id = v_loja and f.estado = 'aberto'
  ), '[]'::jsonb);
end;
$$;

-- Totais do topo e valor por faixa de atraso. Só dono e gerente.
create or replace function public.fiados_resumo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ini timestamptz;
  v_fim timestamptz;
  v_r jsonb;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Os totais do fiado são de dono e gerente.');
  v_loja := plataforma.loja_atual();
  select l.inicio, l.fim into v_ini, v_fim from plataforma.limites_mes(date_trunc('month', v_hoje)::date) l;
  select jsonb_build_object(
    'a_receber', coalesce(sum(x.aberto), 0),
    'fiados', count(*),
    'vencido', coalesce(sum(x.aberto) filter (where x.dias > 0), 0),
    'clientes_vencidos', count(distinct x.cliente_id) filter (where x.dias > 0),
    'vence_7', coalesce(sum(x.aberto) filter (where x.dias between -7 and 0), 0),
    'vence_7_qtd', count(*) filter (where x.dias between -7 and 0),
    'faixas', jsonb_build_object(
      'a_vencer', coalesce(sum(x.aberto) filter (where x.dias <= 0), 0),
      'd1_30', coalesce(sum(x.aberto) filter (where x.dias between 1 and 30), 0),
      'd31_60', coalesce(sum(x.aberto) filter (where x.dias between 31 and 60), 0),
      'd61_90', coalesce(sum(x.aberto) filter (where x.dias between 61 and 90), 0),
      'd90', coalesce(sum(x.aberto) filter (where x.dias > 90), 0)
    )
  ) into v_r
  from (
    select f.cliente_id, f.valor - f.recebido as aberto, v_hoje - f.vencimento as dias
    from public.fiados f where f.loja_id = v_loja and f.estado = 'aberto'
  ) x;
  return v_r || jsonb_build_object(
    'recebido_mes', coalesce((
      select sum(fr.valor) from public.fiados_recebimentos fr
      where fr.loja_id = v_loja and fr.quando >= v_ini and fr.quando < v_fim), 0)
  );
end;
$$;

-- Recebimentos de fiado entre duas datas (inclusive). Só dono e gerente.
create or replace function public.fiados_recebidos(p_ini date, p_fim date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Os recebimentos são de dono e gerente.');
  if p_ini is null or p_fim is null or p_fim < p_ini or p_fim - p_ini > 400 then
    raise exception 'Período inválido.' using errcode = 'P0001', hint = 'periodo_invalido';
  end if;
  v_loja := plataforma.loja_atual();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', fr.id,
      'quando', fr.quando,
      'cliente_id', c.id,
      'cliente', c.nome,
      'venda_id', v.id,
      'numero', v.numero,
      'forma', fp.nome,
      'valor', fr.valor,
      'quem', fr.quem
    ) order by fr.quando desc)
    from public.fiados_recebimentos fr
    join public.fiados f on f.id = fr.fiado_id
    join public.clientes c on c.id = f.cliente_id
    join public.vendas v on v.id = f.venda_id
    join public.formas_pagamento fp on fp.id = fr.forma_id
    where fr.loja_id = v_loja
      and fr.quando >= (p_ini::timestamp at time zone 'America/Sao_Paulo')
      and fr.quando < ((p_fim + 1)::timestamp at time zone 'America/Sao_Paulo')
  ), '[]'::jsonb);
end;
$$;

-- Histórico de vencimentos e cobranças dos fiados de um cliente (ficha do cliente).
create or replace function public.historico_fiados_cliente(p_cliente uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver o fiado.');
  v_loja := plataforma.loja_atual();
  return jsonb_build_object(
    'vencimentos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'fiado_id', fv.fiado_id, 'antigo', fv.vencimento_antigo, 'novo', fv.vencimento_novo,
        'motivo', fv.motivo, 'quem', fv.quem, 'quando', fv.quando) order by fv.quando desc)
      from public.fiados_vencimentos fv join public.fiados f on f.id = fv.fiado_id
      where fv.loja_id = v_loja and f.cliente_id = p_cliente), '[]'::jsonb),
    'cobrancas', coalesce((
      select jsonb_agg(jsonb_build_object('fiados', fc.fiados, 'quem', fc.quem, 'quando', fc.quando) order by fc.quando desc)
      from public.fiados_cobrancas fc
      where fc.loja_id = v_loja and fc.cliente_id = p_cliente), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Ações
-- ---------------------------------------------------------------------------

-- Receber tudo de um cliente: o valor abate do fiado que vence primeiro para o último.
create or replace function public.receber_fiados_cliente(p_cliente uuid, p_forma uuid, p_valor numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_valor numeric := round(coalesce(p_valor, 0), 2);
  v_total numeric;
  v_resto numeric;
  v_parte numeric;
  v_quitados int := 0;
  v_fiado record;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para receber.');
  if plataforma.caixa_aberto() is null then
    raise exception 'Abra o caixa para receber.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  v_loja := plataforma.loja_atual();
  -- Trava os fiados do cliente antes de somar, para dois recebimentos ao mesmo tempo não passarem do total.
  perform 1 from public.fiados f
  where f.loja_id = v_loja and f.cliente_id = p_cliente and f.estado = 'aberto'
  order by f.id for update;
  select coalesce(sum(f.valor - f.recebido), 0) into v_total
  from public.fiados f where f.loja_id = v_loja and f.cliente_id = p_cliente and f.estado = 'aberto';
  if v_total = 0 then
    raise exception 'Este cliente não tem fiado em aberto.' using errcode = 'P0001', hint = 'fiado_fechado';
  end if;
  if v_valor <= 0 or v_valor > v_total then
    raise exception 'Valor inválido. Em aberto: %.', plataforma.brl(v_total) using errcode = 'P0001', hint = 'valor_invalido';
  end if;
  v_resto := v_valor;
  for v_fiado in
    select f.id, f.valor - f.recebido as aberto from public.fiados f
    where f.loja_id = v_loja and f.cliente_id = p_cliente and f.estado = 'aberto'
    order by f.vencimento, f.criado_em, f.id
  loop
    exit when v_resto <= 0;
    v_parte := least(v_resto, v_fiado.aberto);
    perform public.receber_fiado(v_fiado.id, p_forma, v_parte);
    if v_parte = v_fiado.aberto then
      v_quitados := v_quitados + 1;
    end if;
    v_resto := v_resto - v_parte;
  end loop;
  return jsonb_build_object('quitados', v_quitados, 'restante', v_total - v_valor);
end;
$$;

-- Muda o vencimento de um fiado em aberto. Dono e gerente, com motivo.
create or replace function public.mudar_vencimento_fiado(p_fiado uuid, p_vencimento date, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fiado public.fiados;
  v_motivo text := trim(coalesce(p_motivo, ''));
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente mudam o vencimento.');
  select * into v_fiado from public.fiados f where f.id = p_fiado and f.loja_id = plataforma.loja_atual() for update;
  if v_fiado.id is null or v_fiado.estado <> 'aberto' then
    raise exception 'Este fiado não está em aberto.' using errcode = 'P0001', hint = 'fiado_fechado';
  end if;
  if p_vencimento is null or p_vencimento < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'O novo vencimento não pode ser no passado.' using errcode = 'P0001', hint = 'vencimento_invalido';
  end if;
  if p_vencimento = v_fiado.vencimento then
    raise exception 'Escolha uma data diferente da atual.' using errcode = 'P0001', hint = 'vencimento_invalido';
  end if;
  if length(v_motivo) < 3 or length(v_motivo) > 300 then
    raise exception 'Conte o motivo da mudança.' using errcode = 'P0001', hint = 'motivo_invalido';
  end if;
  insert into public.fiados_vencimentos (tenant_id, loja_id, fiado_id, vencimento_antigo, vencimento_novo, motivo, quem)
  values (v_fiado.tenant_id, v_fiado.loja_id, v_fiado.id, v_fiado.vencimento, p_vencimento, v_motivo, auth.uid());
  update public.fiados set vencimento = p_vencimento where id = v_fiado.id;
end;
$$;

-- Dá baixa num fiado que não será pago. Só o dono, com motivo. Não se desfaz.
create or replace function public.perdoar_fiado(p_fiado uuid, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fiado public.fiados;
  v_motivo text := trim(coalesce(p_motivo, ''));
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono dá baixa em fiado.');
  select * into v_fiado from public.fiados f where f.id = p_fiado and f.loja_id = plataforma.loja_atual() for update;
  if v_fiado.id is null or v_fiado.estado <> 'aberto' then
    raise exception 'Este fiado não está em aberto.' using errcode = 'P0001', hint = 'fiado_fechado';
  end if;
  if length(v_motivo) < 3 or length(v_motivo) > 300 then
    raise exception 'Conte o motivo da baixa.' using errcode = 'P0001', hint = 'motivo_invalido';
  end if;
  update public.fiados set estado = 'perdoado', perdoado_em = now(), perdoado_por = auth.uid(),
    motivo_perdao = v_motivo, valor_perdoado = valor - recebido
  where id = v_fiado.id;
  return jsonb_build_object('perdoado', v_fiado.valor - v_fiado.recebido);
end;
$$;

-- Registra que o botão "Cobrar" foi usado para um cliente. A mensagem não é gravada.
create or replace function public.registrar_cobranca_fiado(p_cliente uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_tenant uuid;
  v_fiados uuid[];
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para cobrar.');
  v_loja := plataforma.loja_atual();
  v_tenant := plataforma.tenant_atual();
  select array_agg(f.id order by f.vencimento) into v_fiados
  from public.fiados f where f.loja_id = v_loja and f.cliente_id = p_cliente and f.estado = 'aberto';
  if v_fiados is null then
    raise exception 'Este cliente não tem fiado em aberto.' using errcode = 'P0001', hint = 'fiado_fechado';
  end if;
  insert into public.fiados_cobrancas (tenant_id, loja_id, cliente_id, fiados, quem)
  values (v_tenant, v_loja, p_cliente, v_fiados, auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- DRE: linha informativa "fiado perdoado", fora do resultado.
-- ---------------------------------------------------------------------------

create or replace function plataforma.fiado_perdoado_mes(p_loja uuid, p_mes date)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(f.valor_perdoado), 0)
  from public.fiados f, plataforma.limites_mes(date_trunc('month', p_mes)::date) l
  where f.loja_id = p_loja and f.perdoado_em >= l.inicio and f.perdoado_em < l.fim;
$$;
revoke all on function plataforma.fiado_perdoado_mes(uuid, date) from public, anon, authenticated;

create or replace function public.dre(p_mes date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mes date := date_trunc('month', p_mes)::date;
  v_ant date := (date_trunc('month', p_mes) - interval '1 month')::date;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O DRE é de dono e gerente.');
  return jsonb_build_object(
    'atual', plataforma.calcular_dre(plataforma.loja_atual(), v_mes)
      || jsonb_build_object('fiado_perdoado', plataforma.fiado_perdoado_mes(plataforma.loja_atual(), v_mes)),
    'anterior', plataforma.calcular_dre(plataforma.loja_atual(), v_ant)
      || jsonb_build_object('fiado_perdoado', plataforma.fiado_perdoado_mes(plataforma.loja_atual(), v_ant))
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Devolução (M9): o fiado perdoado também é abatido.
-- ---------------------------------------------------------------------------

create or replace function public.detalhe_troca(p_venda uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_venda public.vendas;
  v_fator numeric;
  v_prazo int;
  v_dias int;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para fazer troca.');
  select * into v_venda from public.vendas v where v.id = p_venda and v.loja_id = plataforma.loja_atual();
  if v_venda.id is null then
    return null;
  end if;
  select lj.prazo_troca into v_prazo from public.lojas lj where lj.id = v_venda.loja_id;
  v_dias := (now() at time zone 'America/Sao_Paulo')::date - (v_venda.criada_em at time zone 'America/Sao_Paulo')::date;
  v_fator := case when v_venda.subtotal - v_venda.desconto_itens > 0
    then v_venda.total / (v_venda.subtotal - v_venda.desconto_itens) else 0 end;
  return jsonb_build_object(
    'id', v_venda.id, 'numero', v_venda.numero, 'criada_em', v_venda.criada_em, 'total', v_venda.total,
    'estado', v_venda.estado, 'dias', v_dias, 'prazo', v_prazo, 'fora_prazo', v_dias > v_prazo,
    'cliente', (select jsonb_build_object('id', c.id, 'nome', c.nome, 'telefone', c.telefone, 'email', c.email)
                from public.clientes c where c.id = v_venda.cliente_id),
    'fiado_aberto', coalesce((select sum(f.valor - f.recebido) from public.fiados f where f.venda_id = v_venda.id and f.estado in ('aberto', 'perdoado')), 0),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', i.id, 'descricao', i.descricao, 'codigo', i.codigo, 'kit', i.kit, 'quantidade', i.quantidade,
        'devolvido', coalesce(d.qtd, 0), 'disponivel', i.quantidade - coalesce(d.qtd, 0),
        'valor_unitario', round(i.total / i.quantidade * v_fator, 2)
      ) order by i.id)
      from public.vendas_itens i
      left join (select di.venda_item_id, sum(di.quantidade)::int as qtd from public.devolucoes_itens di group by di.venda_item_id) d
        on d.venda_item_id = i.id
      where i.venda_id = v_venda.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Registra a devolução de uma vez.
-- p: {id, venda_id, cliente_id?, destino: credito | reembolso, forma_reembolso?, pin?, observacao?,
--     itens: [{item_id, quantidade, estado: lacrado | defeito}]}
-- Reenvio com o mesmo id devolve a devolução já gravada.
create or replace function public.registrar_devolucao(p jsonb)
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
  v_existente public.devolucoes;
  v_caixa uuid;
  v_venda public.vendas;
  v_prazo int;
  v_dias int;
  v_fator numeric;
  v_item jsonb;
  v_vi record;
  v_qtd int;
  v_ja int;
  v_estado text;
  v_valor numeric;
  v_total numeric := 0;
  v_itens jsonb := '[]'::jsonb;
  v_motivos text[] := '{}';
  v_liberou uuid;
  v_destino text := coalesce(nullif(p ->> 'destino', ''), 'credito');
  v_forma_id uuid;
  v_cliente uuid;
  v_fiado public.fiados;
  v_abate numeric := 0;
  v_resto numeric;
  v_credito numeric := 0;
  v_reembolso numeric := 0;
  v_di_id bigint;
  v_comp record;
  v_perda uuid;
  v_custo numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para fazer troca.');
  if v_id is null then
    raise exception 'Devolução sem identificador. Recarregue a página.' using errcode = 'P0001', hint = 'sem_id';
  end if;
  select * into v_existente from public.devolucoes d where d.id = v_id;
  if v_existente.id is not null then
    return jsonb_build_object('id', v_existente.id, 'valor', v_existente.valor_total, 'fiado', v_existente.valor_fiado,
      'credito', v_existente.valor_credito, 'reembolso', v_existente.valor_reembolsado, 'cliente_id', v_existente.cliente_id,
      'repetida', true);
  end if;

  v_caixa := plataforma.caixa_aberto();
  if v_caixa is null then
    raise exception 'Abra o caixa para fazer a troca.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  select * into v_venda from public.vendas v
  where v.id = nullif(p ->> 'venda_id', '')::uuid and v.loja_id = v_loja for update;
  if v_venda.id is null or v_venda.estado <> 'concluida' then
    raise exception 'Venda não encontrada ou cancelada.' using errcode = 'P0001', hint = 'venda_invalida';
  end if;

  select lj.prazo_troca into v_prazo from public.lojas lj where lj.id = v_loja;
  v_dias := (now() at time zone 'America/Sao_Paulo')::date - (v_venda.criada_em at time zone 'America/Sao_Paulo')::date;
  if v_dias > v_prazo then
    v_motivos := array_append(v_motivos, format('A venda tem %s dias e o prazo de troca é de %s.', v_dias, v_prazo));
  end if;
  v_fator := case when v_venda.subtotal - v_venda.desconto_itens > 0
    then v_venda.total / (v_venda.subtotal - v_venda.desconto_itens) else 0 end;

  -- 1ª passada: confere os itens e calcula o valor.
  if jsonb_array_length(coalesce(p -> 'itens', '[]'::jsonb)) = 0 then
    raise exception 'Escolha os itens que voltaram.' using errcode = 'P0001', hint = 'sem_itens';
  end if;
  for v_item in select * from jsonb_array_elements(p -> 'itens') loop
    v_qtd := case when (v_item ->> 'quantidade') ~ '^\s*[0-9]{1,4}\s*$' then (v_item ->> 'quantidade')::int end;
    if v_qtd is null or v_qtd = 0 then
      continue;
    end if;
    select i.id, i.variacao_id, i.kit, i.descricao, i.quantidade, i.total, c.custo_unitario into v_vi
    from public.vendas_itens i left join public.vendas_itens_custo c on c.item_id = i.id
    where i.id = (v_item ->> 'item_id')::bigint and i.venda_id = v_venda.id;
    if not found then
      raise exception 'Item não é desta venda.' using errcode = 'P0001', hint = 'item_invalido';
    end if;
    select coalesce(sum(di.quantidade), 0) into v_ja from public.devolucoes_itens di where di.venda_item_id = v_vi.id;
    if v_qtd > v_vi.quantidade - v_ja then
      raise exception 'Só restam % unidade(s) de % para devolver.', v_vi.quantidade - v_ja, v_vi.descricao
        using errcode = 'P0001', hint = 'quantidade_invalida', detail = v_vi.id::text;
    end if;
    v_estado := v_item ->> 'estado';
    if v_estado is null or v_estado not in ('lacrado', 'defeito') then
      raise exception 'Informe se % está lacrado ou com defeito.', v_vi.descricao using errcode = 'P0001', hint = 'estado_invalido';
    end if;
    if v_estado = 'defeito' and not ('Produto aberto com defeito.' = any (v_motivos)) then
      v_motivos := array_append(v_motivos, 'Produto aberto com defeito.');
    end if;
    v_valor := round(v_vi.total / v_vi.quantidade * v_qtd * v_fator, 2);
    v_total := v_total + v_valor;
    v_itens := v_itens || jsonb_build_object('item_id', v_vi.id, 'variacao_id', v_vi.variacao_id, 'kit', v_vi.kit,
      'quantidade', v_qtd, 'estado', v_estado, 'valor', v_valor, 'custo', v_vi.custo_unitario);
  end loop;
  if jsonb_array_length(v_itens) = 0 then
    raise exception 'Escolha os itens que voltaram.' using errcode = 'P0001', hint = 'sem_itens';
  end if;

  -- Para onde vai o valor: primeiro o fiado aberto da venda.
  select * into v_fiado from public.fiados f where f.venda_id = v_venda.id and f.estado in ('aberto', 'perdoado') for update;
  if found then
    v_abate := least(v_total, v_fiado.valor - v_fiado.recebido);
  end if;
  v_resto := v_total - v_abate;

  if v_destino = 'reembolso' and v_resto > 0 then
    select f.id into v_forma_id from public.formas_pagamento f
    where f.id = nullif(p ->> 'forma_reembolso', '')::uuid and f.loja_id = v_loja and f.ativa
      and f.tipo not in ('fiado', 'credito_loja');
    if v_forma_id is null then
      raise exception 'Escolha como o valor foi devolvido.' using errcode = 'P0001', hint = 'forma_invalida';
    end if;
    v_motivos := array_append(v_motivos, 'Reembolso em dinheiro, Pix ou cartão.');
    v_reembolso := v_resto;
  elsif v_resto > 0 then
    v_cliente := coalesce(v_venda.cliente_id, nullif(p ->> 'cliente_id', '')::uuid);
    if v_cliente is null or not exists (select 1 from public.clientes c where c.id = v_cliente and c.tenant_id = v_tenant) then
      raise exception 'Escolha o cliente que vai receber o crédito.' using errcode = 'P0001', hint = 'sem_cliente';
    end if;
    v_credito := v_resto;
  end if;

  -- Liberação: fora do prazo, defeito ou reembolso. O caixa usa o PIN.
  if array_length(v_motivos, 1) > 0 then
    if v_papel in ('dono', 'gerente') then
      v_liberou := auth.uid();
    elsif nullif(p ->> 'pin', '') is null then
      raise exception '% Peça a liberação de dono ou gerente.', array_to_string(v_motivos, ' ')
        using errcode = 'P0001', hint = 'liberacao_necessaria';
    else
      v_liberou := plataforma.dono_ou_gerente_pelo_pin(p ->> 'pin');
      if v_liberou is null then
        raise exception 'PIN inválido.' using errcode = 'P0001', hint = 'pin_invalido';
      end if;
    end if;
  end if;

  insert into public.devolucoes (id, tenant_id, loja_id, venda_id, cliente_id, caixa_id, valor_total, valor_fiado,
    valor_credito, valor_reembolsado, forma_reembolso_id, liberada_por, registrada_por, observacao)
  values (v_id, v_tenant, v_loja, v_venda.id, coalesce(v_cliente, v_venda.cliente_id), v_caixa, v_total, v_abate,
    v_credito, v_reembolso, case when v_reembolso > 0 then v_forma_id end, v_liberou, auth.uid(),
    nullif(left(trim(coalesce(p ->> 'observacao', '')), 300), ''));

  -- 2ª passada: grava os itens e acerta o estoque.
  for v_item in select * from jsonb_array_elements(v_itens) loop
    v_qtd := (v_item ->> 'quantidade')::int;
    insert into public.devolucoes_itens (devolucao_id, tenant_id, loja_id, venda_item_id, variacao_id, quantidade, estado, valor, custo_unitario)
    values (v_id, v_tenant, v_loja, (v_item ->> 'item_id')::bigint, (v_item ->> 'variacao_id')::uuid, v_qtd,
      v_item ->> 'estado', (v_item ->> 'valor')::numeric, (v_item ->> 'custo')::numeric)
    returning id into v_di_id;

    for v_comp in
      select k.variacao_id, k.quantidade from public.kits_componentes k
      where (v_item ->> 'kit')::boolean and k.kit_variacao_id = (v_item ->> 'variacao_id')::uuid
      union all
      select (v_item ->> 'variacao_id')::uuid, 1 where not (v_item ->> 'kit')::boolean
    loop
      if v_item ->> 'estado' = 'lacrado' then
        perform plataforma.movimentar(v_comp.variacao_id, v_venda.local_id, 'devolucao', v_qtd * v_comp.quantidade,
          'venda', v_venda.id, 'Devolução da venda ' || v_venda.numero, true);
      else
        -- Com defeito: não volta ao estoque; vira perda já aprovada por quem liberou.
        v_perda := gen_random_uuid();
        select c.custo into v_custo from public.variacoes_custo c where c.variacao_id = v_comp.variacao_id;
        insert into public.perdas (id, tenant_id, loja_id, local_id, variacao_id, quantidade, motivo, observacao,
          estado, registrada_por, decidida_por, decidida_em)
        values (v_perda, v_tenant, v_loja, v_venda.local_id, v_comp.variacao_id, v_qtd * v_comp.quantidade, 'estragou',
          left('Devolvido com defeito na venda ' || v_venda.numero
            || coalesce(': ' || nullif(trim(coalesce(p ->> 'observacao', '')), ''), ''), 300),
          'aprovada', auth.uid(), coalesce(v_liberou, auth.uid()), now());
        insert into public.perdas_valores (perda_id, tenant_id, loja_id, custo_unitario, valor_total, competencia)
        values (v_perda, v_tenant, v_loja, coalesce(v_custo, 0), coalesce(v_custo, 0) * v_qtd * v_comp.quantidade,
          date_trunc('month', now() at time zone 'America/Sao_Paulo')::date);
      end if;
    end loop;
  end loop;

  -- Fiado: abate o aberto ou o perdoado (o perdoado nunca foi pago, então não vira crédito). Se zerar, fica recebido (ou cancelado, se nada tinha sido pago).
  if v_abate > 0 then
    if v_abate = v_fiado.valor - v_fiado.recebido then
      if v_fiado.recebido = 0 then
        update public.fiados set estado = 'cancelado',
          valor_perdoado = case when estado = 'perdoado' then 0 end where id = v_fiado.id;
      else
        update public.fiados set valor = recebido, estado = 'recebido',
          valor_perdoado = case when estado = 'perdoado' then 0 end where id = v_fiado.id;
      end if;
    else
      update public.fiados set valor = valor - v_abate,
        valor_perdoado = case when estado = 'perdoado' then valor_perdoado - v_abate end where id = v_fiado.id;
    end if;
  end if;

  if v_credito > 0 then
    insert into public.creditos_clientes (tenant_id, loja_id, cliente_id, valor, origem, referencia_id, quem)
    values (v_tenant, v_loja, v_cliente, v_credito, 'devolucao', v_id, auth.uid());
  end if;

  return jsonb_build_object('id', v_id, 'valor', v_total, 'fiado', v_abate, 'credito', v_credito, 'reembolso', v_reembolso,
    'cliente_id', coalesce(v_cliente, v_venda.cliente_id),
    'saldo_credito', (select coalesce(sum(cc.valor), 0) from public.creditos_clientes cc where cc.cliente_id = coalesce(v_cliente, v_venda.cliente_id)));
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
    'public.lista_fiados()',
    'public.fiados_resumo()',
    'public.fiados_recebidos(date, date)',
    'public.historico_fiados_cliente(uuid)',
    'public.receber_fiados_cliente(uuid, uuid, numeric)',
    'public.mudar_vencimento_fiado(uuid, date, text)',
    'public.perdoar_fiado(uuid, text)',
    'public.registrar_cobranca_fiado(uuid)',
    'public.dre(date)',
    'public.detalhe_troca(uuid)',
    'public.registrar_devolucao(jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
