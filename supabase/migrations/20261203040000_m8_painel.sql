-- M8 Painel e compras: painel do dono, Início do caixa, ranking, margem, produtos parados e reposição.
-- Nenhuma tabela nova. Tudo é calculado na hora a partir das tabelas dos outros módulos.
-- Especificação: docs/modulos/m8-painel-compras.md.

create index if not exists movimentos_loja_tipo on public.movimentos (loja_id, tipo, quando);

-- ---------------------------------------------------------------------------
-- Auxiliares internos (sem acesso direto pelo app)
-- ---------------------------------------------------------------------------

-- Itens das vendas concluídas num intervalo, com o valor pago de fato:
-- total do item com o desconto da venda repartido na proporção (mesma regra do M9).
create or replace function plataforma.itens_vendidos(p_loja uuid, p_ini timestamptz, p_fim timestamptz)
returns table (venda_id uuid, variacao_id uuid, kit boolean, quantidade int, valor numeric, custo_unitario numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, i.variacao_id, i.kit, i.quantidade,
    round(i.total * case when v.subtotal - v.desconto_itens > 0 then v.total / (v.subtotal - v.desconto_itens) else 0 end, 2),
    c.custo_unitario
  from public.vendas_itens i
  join public.vendas v on v.id = i.venda_id
  left join public.vendas_itens_custo c on c.item_id = i.id
  where v.loja_id = p_loja and v.estado = 'concluida' and v.criada_em >= p_ini and v.criada_em < p_fim
$$;
revoke all on function plataforma.itens_vendidos(uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- Números de venda de um intervalo: total vendido no balcão, ticket médio e lucro bruto.
-- Lucro bruto = vendido − devoluções − (custo do que saiu − custo do que voltou lacrado).
create or replace function plataforma.numeros_periodo(p_loja uuid, p_ini timestamptz, p_fim timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with v as (
    select count(*)::int as vendas, coalesce(sum(x.total), 0) as total
    from public.vendas x
    where x.loja_id = p_loja and x.estado = 'concluida' and x.criada_em >= p_ini and x.criada_em < p_fim
  ),
  custo as (
    select coalesce(sum(i.quantidade * coalesce(i.custo_unitario, 0)), 0) as cmv,
      count(*) filter (where i.custo_unitario is null)::int as sem_custo
    from plataforma.itens_vendidos(p_loja, p_ini, p_fim) i
  ),
  dev as (
    select coalesce(sum(d.valor_total), 0) as valor
    from public.devolucoes d
    where d.loja_id = p_loja and d.registrada_em >= p_ini and d.registrada_em < p_fim
  ),
  dev_custo as (
    select coalesce(sum(di.quantidade * coalesce(di.custo_unitario, 0)), 0) as custo
    from public.devolucoes_itens di
    join public.devolucoes d on d.id = di.devolucao_id
    where d.loja_id = p_loja and di.estado = 'lacrado' and d.registrada_em >= p_ini and d.registrada_em < p_fim
  )
  select jsonb_build_object(
    'vendas', v.vendas,
    'total', v.total,
    'ticket', case when v.vendas > 0 then round(v.total / v.vendas, 2) else 0 end,
    'devolucoes', dev.valor,
    'lucro_bruto', v.total - dev.valor - (custo.cmv - dev_custo.custo),
    'sem_custo', custo.sem_custo
  )
  from v, custo, dev, dev_custo
$$;
revoke all on function plataforma.numeros_periodo(uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Painel do dono e do gerente
-- ---------------------------------------------------------------------------
-- Hoje é comparado com o mesmo dia da semana passada, até o mesmo horário.
-- O mês é comparado com o mês anterior até o mesmo dia e horário.
create or replace function public.painel()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_fuso constant text := 'America/Sao_Paulo';
  v_loja uuid := plataforma.loja_atual();
  v_agora timestamp := now() at time zone 'America/Sao_Paulo';
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_mes date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_caixa uuid;
  v_caixa_desde timestamptz;
  v_estado_loja text;
  v_hoje_num jsonb;
  v_mes_num jsonb;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O painel completo é de dono e gerente.');

  select c.id, c.aberto_em into v_caixa, v_caixa_desde
  from public.caixas c where c.loja_id = v_loja and c.estado = 'aberto';
  select l.estado into v_estado_loja from public.lojas l where l.id = v_loja;

  -- Hoje e o mês vão até o fim do dia e do mês, sem corte no horário de agora.
  v_hoje_num := plataforma.numeros_periodo(v_loja, v_hoje::timestamp at time zone v_fuso, (v_hoje + 1)::timestamp at time zone v_fuso);
  v_mes_num := plataforma.numeros_periodo(v_loja, v_mes::timestamp at time zone v_fuso, (v_mes + interval '1 month') at time zone v_fuso);

  return jsonb_build_object(
    'hoje', v_hoje_num,
    'hoje_anterior', plataforma.numeros_periodo(v_loja,
      (v_hoje - 7)::timestamp at time zone v_fuso, (v_agora - interval '7 days') at time zone v_fuso),
    'mes', v_mes_num,
    'mes_anterior', plataforma.numeros_periodo(v_loja,
      (v_mes - interval '1 month') at time zone v_fuso,
      least(v_agora - interval '1 month', v_mes::timestamp) at time zone v_fuso),

    -- Vendas de cada dia do mês até hoje, para o gráfico.
    'grafico', (
      select coalesce(jsonb_agg(jsonb_build_object('dia', d.dia::date, 'total', coalesce(t.total, 0)) order by d.dia), '[]'::jsonb)
      from generate_series(v_mes::timestamp, v_hoje::timestamp, interval '1 day') as d(dia)
      left join (
        select (x.criada_em at time zone v_fuso)::date as dia, sum(x.total) as total
        from public.vendas x
        where x.loja_id = v_loja and x.estado = 'concluida' and x.criada_em >= v_mes::timestamp at time zone v_fuso
        group by 1
      ) t on t.dia = d.dia::date
    ),

    'caixa', case when v_caixa is null then null else jsonb_build_object(
      'id', v_caixa,
      'aberto_em', v_caixa_desde,
      'dinheiro', (plataforma.esperado_caixa(v_caixa) ->> 'dinheiro')::numeric,
      'esquecido', (v_caixa_desde at time zone v_fuso)::date < v_hoje
    ) end,

    -- Lista "Precisa da sua atenção".
    'atencao', jsonb_build_object(
      'perdas_pendentes', (
        select count(*)::int from public.perdas p where p.loja_id = v_loja and p.estado = 'pendente'),
      'contas_vencidas', (
        select jsonb_build_object('quantidade', count(*)::int, 'valor', coalesce(sum(d.valor_previsto), 0))
        from public.despesas d where d.loja_id = v_loja and d.estado = 'a_pagar' and d.vencimento < v_hoje),
      'contas_semana', (
        select jsonb_build_object('quantidade', count(*)::int, 'valor', coalesce(sum(d.valor_previsto), 0))
        from public.despesas d where d.loja_id = v_loja and d.estado = 'a_pagar' and d.vencimento between v_hoje and v_hoje + 7),
      'fiados_vencidos', (
        select jsonb_build_object('quantidade', count(*)::int, 'valor', coalesce(sum(f.valor - f.recebido), 0))
        from public.fiados f where f.loja_id = v_loja and f.estado = 'aberto' and f.vencimento < v_hoje),
      'abaixo_minimo', (
        select count(*)::int
        from public.variacoes_estoque e
        join public.variacoes va on va.id = e.variacao_id
        left join (select s.variacao_id, sum(s.quantidade) as qtd from public.saldos s where s.loja_id = v_loja group by 1) t
          on t.variacao_id = e.variacao_id
        where e.loja_id = v_loja and va.ativo and coalesce(t.qtd, 0) < e.minimo),
      'sem_custo_mes', (v_mes_num ->> 'sem_custo')::int,
      'ajustes_semana', (
        select coalesce(jsonb_agg(to_jsonb(a) order by a.quando desc), '[]'::jsonb)
        from (
          select m.quando, plataforma.descrever_variacao(m.variacao_id) as produto, m.quantidade,
            m.quantidade * coalesce(m.custo_unitario, 0) as valor, coalesce(u.nome, u.email) as quem
          from public.movimentos m
          left join public.usuarios_loja u on u.usuario_id = m.quem and u.loja_id = m.loja_id
          where m.loja_id = v_loja and m.tipo = 'ajuste' and m.quando >= now() - interval '7 days'
          order by m.quando desc
          limit 20
        ) a)
    ),
    'checklist', case when v_estado_loja <> 'ativo' then public.checklist_ativacao() end,

    -- Os 5 produtos mais vendidos do mês, por valor.
    'top_produtos', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.valor desc), '[]'::jsonb)
      from (
        select i.variacao_id, plataforma.descrever_variacao(i.variacao_id) as produto,
          sum(i.quantidade)::int as quantidade, sum(i.valor) as valor
        from plataforma.itens_vendidos(v_loja, v_mes::timestamp at time zone v_fuso, (v_mes + interval '1 month') at time zone v_fuso) i
        group by i.variacao_id
        order by sum(i.valor) desc
        limit 5
      ) t),

    -- Vendas do mês por vendedor.
    'vendedores', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.total desc), '[]'::jsonb)
      from (
        select x.vendedor_id, coalesce(vd.nome, 'Sem vendedor') as nome, count(*)::int as vendas, sum(x.total) as total
        from public.vendas x
        left join public.vendedores vd on vd.id = x.vendedor_id
        where x.loja_id = v_loja and x.estado = 'concluida' and x.criada_em >= v_mes::timestamp at time zone v_fuso
        group by x.vendedor_id, vd.nome
      ) t)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Início do caixa: só o que é dele, sem os valores da loja
-- ---------------------------------------------------------------------------
create or replace function public.painel_caixa()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver o início.');
  return jsonb_build_object(
    'caixa', (
      select jsonb_build_object('id', c.id, 'aberto_em', c.aberto_em,
        'esquecido', (c.aberto_em at time zone 'America/Sao_Paulo')::date < v_hoje)
      from public.caixas c where c.loja_id = v_loja and c.estado = 'aberto'),
    'minhas_vendas', (
      select jsonb_build_object('vendas', count(*)::int, 'total', coalesce(sum(x.total), 0))
      from public.vendas x
      where x.loja_id = v_loja and x.estado = 'concluida' and x.registrada_por = auth.uid()
        and x.criada_em >= v_hoje::timestamp at time zone 'America/Sao_Paulo'),
    'minhas_perdas', (
      select coalesce(jsonb_agg(to_jsonb(p) order by p.registrada_em desc), '[]'::jsonb)
      from (
        select x.id, plataforma.descrever_variacao(x.variacao_id) as produto, x.quantidade, x.motivo, x.estado,
          x.registrada_em, x.motivo_recusa
        from public.perdas x
        where x.loja_id = v_loja and x.registrada_por = auth.uid()
          and (x.estado = 'pendente' or x.decidida_em >= now() - interval '7 days')
        order by x.registrada_em desc
        limit 10
      ) p)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Ranking e margem por variação, no período (datas inclusivas, no fuso da loja)
-- ---------------------------------------------------------------------------
-- Margem só sobre os itens com custo; os sem custo ficam contados à parte.
create or replace function public.vendas_por_produto(p_inicio date, p_fim date, p_tipo text default null, p_marca uuid default null)
returns table (
  variacao_id uuid,
  produto text,
  variacao text,
  marca text,
  tipo text,
  quantidade bigint,
  valor numeric,
  valor_com_custo numeric,
  custo numeric,
  quantidade_sem_custo bigint,
  devolvidas bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select plataforma.exigir_papel(array['dono', 'gerente'], 'Os relatórios são de dono e gerente.');
  with lim as (
    select p_inicio::timestamp at time zone 'America/Sao_Paulo' as ini,
      (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo' as fim
  ),
  agg as (
    select i.variacao_id,
      sum(i.quantidade)::bigint as q,
      sum(i.valor) as v,
      coalesce(sum(i.valor) filter (where i.custo_unitario is not null), 0) as vc,
      coalesce(sum(i.quantidade * i.custo_unitario) filter (where i.custo_unitario is not null), 0) as c,
      coalesce(sum(i.quantidade) filter (where i.custo_unitario is null), 0)::bigint as qsc
    from lim, plataforma.itens_vendidos(plataforma.loja_atual(), lim.ini, lim.fim) i
    group by i.variacao_id
  ),
  dev as (
    select di.variacao_id, sum(di.quantidade)::bigint as q
    from lim, public.devolucoes_itens di
    join public.devolucoes d on d.id = di.devolucao_id
    where d.loja_id = plataforma.loja_atual() and d.registrada_em >= lim.ini and d.registrada_em < lim.fim
    group by di.variacao_id
  )
  select a.variacao_id, p.nome, va.nome, m.nome, p.tipo, a.q, a.v, a.vc, a.c, a.qsc, coalesce(dev.q, 0)
  from agg a
  join public.variacoes va on va.id = a.variacao_id
  join public.produtos p on p.id = va.produto_id
  left join public.marcas m on m.id = p.marca_id
  left join dev on dev.variacao_id = a.variacao_id
  where p_fim >= p_inicio
    and (p_tipo is null or p.tipo = p_tipo)
    and (p_marca is null or p.marca_id = p_marca)
  order by a.v desc, p.nome
$$;

-- ---------------------------------------------------------------------------
-- Produtos parados: com saldo e sem venda nos últimos N dias.
-- Só entra variação que já tinha estoque antes do período (o primeiro movimento é mais antigo),
-- para um produto que acabou de chegar não aparecer como parado.
-- ---------------------------------------------------------------------------
create or replace function public.produtos_parados(p_dias int)
returns table (
  variacao_id uuid,
  produto text,
  variacao text,
  marca text,
  saldo bigint,
  custo numeric,
  valor numeric,
  ultima_venda timestamptz,
  ultima_entrada date
)
language sql
stable
security definer
set search_path = ''
as $$
  select plataforma.exigir_papel(array['dono', 'gerente'], 'Os relatórios são de dono e gerente.');
  with s as (
    select x.variacao_id, sum(x.quantidade)::bigint as qtd
    from public.saldos x where x.loja_id = plataforma.loja_atual()
    group by x.variacao_id having sum(x.quantidade) > 0
  ),
  mv as (
    select m.variacao_id, max(m.quando) filter (where m.tipo = 'venda') as ultima_venda, min(m.quando) as primeiro
    from public.movimentos m join s on s.variacao_id = m.variacao_id
    group by m.variacao_id
  ),
  en as (
    select ei.variacao_id, max(e.data) as ultima
    from public.entradas_itens ei
    join public.entradas e on e.id = ei.entrada_id
    join s on s.variacao_id = ei.variacao_id
    where e.estado = 'confirmada'
    group by ei.variacao_id
  )
  select s.variacao_id, p.nome, va.nome, ma.nome, s.qtd, c.custo, s.qtd * c.custo, mv.ultima_venda, en.ultima
  from s
  join public.variacoes va on va.id = s.variacao_id
  join public.produtos p on p.id = va.produto_id
  left join public.marcas ma on ma.id = p.marca_id
  left join public.variacoes_custo c on c.variacao_id = s.variacao_id
  left join mv on mv.variacao_id = s.variacao_id
  left join en on en.variacao_id = s.variacao_id
  where coalesce(mv.ultima_venda, '-infinity'::timestamptz) < now() - make_interval(days => greatest(p_dias, 1))
    and coalesce(mv.primeiro, now()) < now() - make_interval(days => greatest(p_dias, 1))
  order by s.qtd * coalesce(c.custo, 0) desc, p.nome
$$;

-- ---------------------------------------------------------------------------
-- Reposição: o necessário para cobrir N dias de venda e ainda ficar no mínimo.
-- sugerido = vendido nos últimos N dias + mínimo − saldo nos locais que vendem.
-- O que houver nos outros locais (depósito) é sugerido como transferência antes da compra.
-- ---------------------------------------------------------------------------
create or replace function public.sugestao_reposicao(p_dias int default 30)
returns table (
  variacao_id uuid,
  produto text,
  variacao text,
  marca text,
  codigo text,
  saldo_loja bigint,
  saldo_outros bigint,
  minimo int,
  vendidos bigint,
  sugerido bigint,
  transferir bigint,
  comprar bigint,
  abaixo_minimo boolean,
  fornecedor text,
  ultimo_custo numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select plataforma.exigir_papel(array['dono', 'gerente'], 'A reposição é de dono e gerente.');
  with vend as (
    select m.variacao_id, greatest(-sum(m.quantidade), 0)::bigint as q
    from public.movimentos m
    where m.loja_id = plataforma.loja_atual() and m.tipo in ('venda', 'devolucao')
      and m.quando >= now() - make_interval(days => greatest(p_dias, 1))
    group by m.variacao_id
  ),
  sal as (
    select s.variacao_id,
      coalesce(sum(s.quantidade) filter (where l.vende), 0)::bigint as loja,
      coalesce(sum(greatest(s.quantidade, 0)) filter (where not l.vende), 0)::bigint as outros
    from public.saldos s join public.locais_estoque l on l.id = s.local_id
    where s.loja_id = plataforma.loja_atual()
    group by s.variacao_id
  ),
  base as (
    select va.id, p.nome as produto, va.nome as variacao, ma.nome as marca, va.codigo,
      coalesce(sal.loja, 0) as sl, coalesce(sal.outros, 0) as so, coalesce(e.minimo, 0) as mn, coalesce(vend.q, 0) as vq
    from public.variacoes va
    join public.produtos p on p.id = va.produto_id
    left join public.marcas ma on ma.id = p.marca_id
    left join public.variacoes_estoque e on e.variacao_id = va.id
    left join sal on sal.variacao_id = va.id
    left join vend on vend.variacao_id = va.id
    where va.loja_id = plataforma.loja_atual() and va.ativo and p.ativo and p.tipo <> 'kit'
  ),
  calc as (
    select b.*, greatest(b.vq + b.mn - b.sl, 0) as nec from base b
  ),
  ult as (
    select distinct on (ei.variacao_id) ei.variacao_id, e.fornecedor, ei.custo_unitario
    from public.entradas_itens ei join public.entradas e on e.id = ei.entrada_id
    where e.loja_id = plataforma.loja_atual() and e.estado = 'confirmada'
    order by ei.variacao_id, e.data desc, e.criada_em desc
  )
  select c.id, c.produto, c.variacao, c.marca, c.codigo, c.sl, c.so, c.mn, c.vq, c.nec,
    least(c.nec, c.so), c.nec - least(c.nec, c.so), (c.sl + c.so) < c.mn, ult.fornecedor, ult.custo_unitario
  from calc c
  left join ult on ult.variacao_id = c.id
  where c.nec > 0
  order by ult.fornecedor nulls last, c.produto, c.variacao
$$;

-- ---------------------------------------------------------------------------
-- Permissões: só usuários logados; o papel é checado dentro de cada função.
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.painel()',
    'public.painel_caixa()',
    'public.vendas_por_produto(date, date, text, uuid)',
    'public.produtos_parados(int)',
    'public.sugestao_reposicao(int)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
