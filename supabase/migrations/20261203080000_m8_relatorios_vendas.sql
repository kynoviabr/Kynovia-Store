-- M8: relatórios de venda (primeira parte de docs/modulos/m8-relatorios.md).
-- Mais e menos vendidos, margem e markup, sem saída e comprados juntos. Nenhuma tabela nova.
-- As funções antigas (vendas_por_produto, produtos_parados) continuam, para não quebrar quem as usa.

-- ---------------------------------------------------------------------------
-- Vendas por tamanho num período, já sem as devoluções registradas no período.
-- Filtros em p: marca (uuid), tipo, genero.
-- ---------------------------------------------------------------------------
create or replace function public.relatorio_vendas(p_inicio date, p_fim date, p jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_ini timestamptz;
  v_fim timestamptz;
  v_marca uuid := case when coalesce(p ->> 'marca', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'marca')::uuid end;
  v_tipo text := nullif(p ->> 'tipo', '');
  v_genero text := nullif(p ->> 'genero', '');
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Os relatórios são de dono e gerente.');
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 800 then
    raise exception 'Período inválido.' using errcode = 'P0001', hint = 'periodo_invalido';
  end if;
  v_loja := plataforma.loja_atual();
  v_ini := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  v_fim := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';

  return coalesce((
    with agg as (
      select i.variacao_id,
        sum(i.quantidade) as q,
        sum(i.valor) as v,
        coalesce(sum(i.valor) filter (where i.custo_unitario is not null), 0) as vc,
        coalesce(sum(i.quantidade * i.custo_unitario) filter (where i.custo_unitario is not null), 0) as c,
        coalesce(sum(i.quantidade) filter (where i.custo_unitario is null), 0) as qsc
      from plataforma.itens_vendidos(v_loja, v_ini, v_fim) i
      group by i.variacao_id
    ),
    dev as (
      select di.variacao_id,
        sum(di.quantidade) as q,
        sum(di.valor) as v,
        coalesce(sum(di.valor) filter (where di.custo_unitario is not null), 0) as vc,
        coalesce(sum(di.quantidade * di.custo_unitario) filter (where di.custo_unitario is not null), 0) as c
      from public.devolucoes_itens di
      join public.devolucoes d on d.id = di.devolucao_id
      where d.loja_id = v_loja and d.registrada_em >= v_ini and d.registrada_em < v_fim
      group by di.variacao_id
    )
    select jsonb_agg(jsonb_build_object(
      'variacao_id', va.id,
      'produto_id', pr.id,
      'produto', pr.nome,
      'variacao', va.nome,
      'codigo', va.codigo,
      'marca', m.nome,
      'tipo', pr.tipo,
      'genero', pr.genero,
      'quantidade', a.q - coalesce(d.q, 0),
      'valor', a.v - coalesce(d.v, 0),
      'valor_com_custo', a.vc - coalesce(d.vc, 0),
      'custo', a.c - coalesce(d.c, 0),
      'quantidade_sem_custo', a.qsc,
      'devolvidas', coalesce(d.q, 0),
      'saldo', plataforma.saldo_venda(va.id)
    ) order by a.v - coalesce(d.v, 0) desc, pr.nome)
    from agg a
    join public.variacoes va on va.id = a.variacao_id
    join public.produtos pr on pr.id = va.produto_id
    left join public.marcas m on m.id = pr.marca_id
    left join dev d on d.variacao_id = a.variacao_id
    where (v_marca is null or pr.marca_id = v_marca)
      and (v_tipo is null or pr.tipo = v_tipo)
      and (v_genero is null or pr.genero = v_genero)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Sem saída: com saldo e nenhuma venda nos últimos N dias. Só entra o que já tinha
-- estoque antes do período (mesma regra de produtos_parados).
-- ---------------------------------------------------------------------------
create or replace function public.relatorio_sem_saida(p_dias int, p jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_dias int := greatest(coalesce(p_dias, 30), 1);
  v_marca uuid := case when coalesce(p ->> 'marca', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'marca')::uuid end;
  v_tipo text := nullif(p ->> 'tipo', '');
  v_genero text := nullif(p ->> 'genero', '');
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Os relatórios são de dono e gerente.');
  v_loja := plataforma.loja_atual();
  return coalesce((
    with s as (
      select x.variacao_id, sum(x.quantidade) as qtd
      from public.saldos x where x.loja_id = v_loja
      group by x.variacao_id having sum(x.quantidade) > 0
    ),
    mv as (
      select m.variacao_id, max(m.quando) filter (where m.tipo = 'venda') as ultima_venda, min(m.quando) as primeiro
      from public.movimentos m join s on s.variacao_id = m.variacao_id
      where m.loja_id = v_loja
      group by m.variacao_id
    ),
    en as (
      select ei.variacao_id, max(e.data) as ultima
      from public.entradas_itens ei
      join public.entradas e on e.id = ei.entrada_id
      join s on s.variacao_id = ei.variacao_id
      where e.estado = 'confirmada' and e.loja_id = v_loja
      group by ei.variacao_id
    )
    select jsonb_agg(jsonb_build_object(
      'variacao_id', va.id,
      'produto_id', pr.id,
      'produto', pr.nome,
      'variacao', va.nome,
      'codigo', va.codigo,
      'marca', ma.nome,
      'tipo', pr.tipo,
      'genero', pr.genero,
      'saldo', s.qtd,
      'custo', c.custo,
      'valor', case when c.custo is null then null else s.qtd * c.custo end,
      'ultima_venda', mv.ultima_venda,
      'ultima_entrada', en.ultima,
      'dias_sem_venda', ((now() at time zone 'America/Sao_Paulo')::date
        - (coalesce(mv.ultima_venda, mv.primeiro) at time zone 'America/Sao_Paulo')::date)
    ) order by s.qtd * coalesce(c.custo, 0) desc, pr.nome)
    from s
    join public.variacoes va on va.id = s.variacao_id
    join public.produtos pr on pr.id = va.produto_id
    left join public.marcas ma on ma.id = pr.marca_id
    left join public.variacoes_custo c on c.variacao_id = s.variacao_id
    left join mv on mv.variacao_id = s.variacao_id
    left join en on en.variacao_id = s.variacao_id
    where coalesce(mv.ultima_venda, '-infinity'::timestamptz) < now() - make_interval(days => v_dias)
      and coalesce(mv.primeiro, now()) < now() - make_interval(days => v_dias)
      and (v_marca is null or pr.marca_id = v_marca)
      and (v_tipo is null or pr.tipo = v_tipo)
      and (v_genero is null or pr.genero = v_genero)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Comprados juntos: pares de produtos na mesma venda, com pelo menos 2 vendas juntas.
-- "a_leva_b" = vendas com A e B ÷ vendas com A. Kit conta como um produto.
-- p_produto (opcional): só os pares com este produto.
-- ---------------------------------------------------------------------------
create or replace function public.relatorio_comprados_juntos(p_inicio date, p_fim date, p_produto uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_ini timestamptz;
  v_fim timestamptz;
  v_resumo jsonb;
  v_pares jsonb;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Os relatórios são de dono e gerente.');
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 800 then
    raise exception 'Período inválido.' using errcode = 'P0001', hint = 'periodo_invalido';
  end if;
  v_loja := plataforma.loja_atual();
  v_ini := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  v_fim := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';

  with itens as (
    select distinct v.id as venda, va.produto_id as produto
    from public.vendas v
    join public.vendas_itens i on i.venda_id = v.id
    join public.variacoes va on va.id = i.variacao_id
    where v.loja_id = v_loja and v.estado = 'concluida' and v.criada_em >= v_ini and v.criada_em < v_fim
  ),
  por_venda as (select venda, count(*) as n from itens group by venda),
  por_produto as (select produto, count(*) as n from itens group by produto),
  pares as (
    select a.produto as pa, b.produto as pb, count(*) as n
    from itens a join itens b on a.venda = b.venda and a.produto < b.produto
    group by a.produto, b.produto
    having count(*) >= 2
  )
  select
    (select jsonb_build_object(
      'vendas', count(*),
      'vendas_multi', count(*) filter (where n > 1),
      'media_produtos', coalesce(round(avg(n), 2), 0)
    ) from por_venda),
    (select coalesce(jsonb_agg(jsonb_build_object(
      'a', jsonb_build_object('id', pa.id, 'nome', pa.nome, 'marca', ma.nome),
      'b', jsonb_build_object('id', pb.id, 'nome', pb.nome, 'marca', mb.nome),
      'juntas', x.n,
      'a_leva_b', round(x.n * 100.0 / na.n, 1),
      'b_leva_a', round(x.n * 100.0 / nb.n, 1)
    ) order by x.n desc, pa.nome, pb.nome), '[]'::jsonb)
    from (select * from pares order by n desc limit 300) x
    join public.produtos pa on pa.id = x.pa
    join public.produtos pb on pb.id = x.pb
    left join public.marcas ma on ma.id = pa.marca_id
    left join public.marcas mb on mb.id = pb.marca_id
    join por_produto na on na.produto = x.pa
    join por_produto nb on nb.produto = x.pb
    where p_produto is null or x.pa = p_produto or x.pb = p_produto)
  into v_resumo, v_pares;

  return jsonb_build_object('resumo', v_resumo, 'pares', v_pares);
end;
$$;

-- ---------------------------------------------------------------------------
-- Execução: authenticated chama; anon nenhuma.
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.relatorio_vendas(date, date, jsonb)',
    'public.relatorio_sem_saida(int, jsonb)',
    'public.relatorio_comprados_juntos(date, date, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
