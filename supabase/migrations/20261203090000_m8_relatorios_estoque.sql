-- M8: relatórios de estoque (segunda parte de docs/modulos/m8-relatorios.md).
-- Valor em estoque, giro (maior e menor) e recompra. Nenhuma tabela nova.
-- sugestao_reposicao continua no banco, sem uso pela tela, para não quebrar versões antigas do app.

-- Último fornecedor e último custo de cada variação da loja (da última entrada confirmada).
create or replace function plataforma.ultima_entrada_loja(p_loja uuid)
returns table (variacao_id uuid, fornecedor text, custo_unitario numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (ei.variacao_id) ei.variacao_id, nullif(trim(e.fornecedor), ''), ei.custo_unitario
  from public.entradas_itens ei join public.entradas e on e.id = ei.entrada_id
  where e.loja_id = p_loja and e.estado = 'confirmada'
  order by ei.variacao_id, e.data desc, e.criada_em desc
$$;
revoke all on function plataforma.ultima_entrada_loja(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Valor em estoque: foto de hoje, por tamanho e por local.
-- Filtros em p: marca, tipo, genero, fornecedor (último), local.
-- ---------------------------------------------------------------------------
create or replace function public.relatorio_valor_estoque(p jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_marca uuid := case when coalesce(p ->> 'marca', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'marca')::uuid end;
  v_local uuid := case when coalesce(p ->> 'local', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'local')::uuid end;
  v_tipo text := nullif(p ->> 'tipo', '');
  v_genero text := nullif(p ->> 'genero', '');
  v_fornecedor text := nullif(trim(coalesce(p ->> 'fornecedor', '')), '');
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Os relatórios são de dono e gerente.');
  v_loja := plataforma.loja_atual();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'variacao_id', va.id,
      'produto_id', pr.id,
      'produto', pr.nome,
      'variacao', va.nome,
      'codigo', va.codigo,
      'marca', m.nome,
      'tipo', pr.tipo,
      'genero', pr.genero,
      'local_id', l.id,
      'local', l.nome,
      'vende', l.vende,
      'saldo', s.quantidade,
      'custo', c.custo,
      'preco', va.preco_venda,
      'fornecedor', u.fornecedor
    ) order by s.quantidade * coalesce(c.custo, 0) desc, pr.nome, va.nome, l.nome)
    from public.saldos s
    join public.locais_estoque l on l.id = s.local_id
    join public.variacoes va on va.id = s.variacao_id
    join public.produtos pr on pr.id = va.produto_id
    left join public.marcas m on m.id = pr.marca_id
    left join public.variacoes_custo c on c.variacao_id = va.id
    left join plataforma.ultima_entrada_loja(v_loja) u on u.variacao_id = va.id
    where s.loja_id = v_loja and s.quantidade <> 0
      and (v_marca is null or pr.marca_id = v_marca)
      and (v_tipo is null or pr.tipo = v_tipo)
      and (v_genero is null or pr.genero = v_genero)
      and (v_fornecedor is null or lower(u.fornecedor) = lower(v_fornecedor))
      and (v_local is null or l.id = v_local)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Giro: por tamanho, o vendido no período (saídas por venda menos devoluções) e o saldo
-- no início e no fim do período, refeitos a partir dos movimentos. Todos os locais juntos.
-- ---------------------------------------------------------------------------
create or replace function public.relatorio_giro(p_inicio date, p_fim date, p jsonb default '{}'::jsonb)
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
  v_fornecedor text := nullif(trim(coalesce(p ->> 'fornecedor', '')), '');
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Os relatórios são de dono e gerente.');
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 800 then
    raise exception 'Período inválido.' using errcode = 'P0001', hint = 'periodo_invalido';
  end if;
  v_loja := plataforma.loja_atual();
  v_ini := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  v_fim := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';

  return coalesce((
    with atual as (
      select s.variacao_id, sum(s.quantidade) as q from public.saldos s where s.loja_id = v_loja group by s.variacao_id
    ),
    mov as (
      select m.variacao_id,
        coalesce(sum(m.quantidade) filter (where m.quando >= v_fim), 0) as depois,
        coalesce(sum(m.quantidade) filter (where m.quando >= v_ini and m.quando < v_fim), 0) as periodo,
        coalesce(-sum(m.quantidade) filter (where m.quando >= v_ini and m.quando < v_fim and m.tipo in ('venda', 'devolucao')), 0) as vendido
      from public.movimentos m
      where m.loja_id = v_loja and m.quando >= v_ini
      group by m.variacao_id
    ),
    base as (
      select a.variacao_id,
        a.q as saldo_atual,
        a.q - coalesce(mv.depois, 0) as saldo_fim,
        a.q - coalesce(mv.depois, 0) - coalesce(mv.periodo, 0) as saldo_ini,
        coalesce(mv.vendido, 0) as vendido
      from atual a left join mov mv on mv.variacao_id = a.variacao_id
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
      'vendido', b.vendido,
      'saldo_ini', b.saldo_ini,
      'saldo_fim', b.saldo_fim,
      'saldo_atual', b.saldo_atual,
      'custo', c.custo,
      'fornecedor', u.fornecedor
    ) order by pr.nome, va.nome)
    from base b
    join public.variacoes va on va.id = b.variacao_id
    join public.produtos pr on pr.id = va.produto_id
    left join public.marcas m on m.id = pr.marca_id
    left join public.variacoes_custo c on c.variacao_id = va.id
    left join plataforma.ultima_entrada_loja(v_loja) u on u.variacao_id = va.id
    where (b.vendido > 0 or b.saldo_atual > 0 or b.saldo_ini > 0)
      and (v_marca is null or pr.marca_id = v_marca)
      and (v_tipo is null or pr.tipo = v_tipo)
      and (v_genero is null or pr.genero = v_genero)
      and (v_fornecedor is null or lower(u.fornecedor) = lower(v_fornecedor))
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Recompra: o necessário para cobrir N dias (pela venda média dos últimos B dias)
-- e ainda ficar no mínimo, menos o saldo da loja. O que houver nos outros locais
-- é sugerido como transferência antes da compra.
-- ---------------------------------------------------------------------------
create or replace function public.sugestao_recompra(p_cobertura int default 30, p_base int default 60, p jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_cob int := least(greatest(coalesce(p_cobertura, 30), 1), 365);
  v_base int := least(greatest(coalesce(p_base, 60), 1), 365);
  v_marca uuid := case when coalesce(p ->> 'marca', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'marca')::uuid end;
  v_tipo text := nullif(p ->> 'tipo', '');
  v_genero text := nullif(p ->> 'genero', '');
  v_fornecedor text := nullif(trim(coalesce(p ->> 'fornecedor', '')), '');
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'A recompra é de dono e gerente.');
  v_loja := plataforma.loja_atual();
  return coalesce((
    with vend as (
      select m.variacao_id, greatest(-sum(m.quantidade), 0) as q
      from public.movimentos m
      where m.loja_id = v_loja and m.tipo in ('venda', 'devolucao') and m.quando >= now() - make_interval(days => v_base)
      group by m.variacao_id
    ),
    sal as (
      select s.variacao_id,
        coalesce(sum(s.quantidade) filter (where l.vende), 0) as loja,
        coalesce(sum(greatest(s.quantidade, 0)) filter (where not l.vende), 0) as outros
      from public.saldos s join public.locais_estoque l on l.id = s.local_id
      where s.loja_id = v_loja
      group by s.variacao_id
    ),
    base as (
      select va.id, pr.id as produto_id, pr.nome as produto, va.nome as variacao, va.codigo, ma.nome as marca, pr.tipo, pr.genero,
        coalesce(sal.loja, 0) as sl, coalesce(sal.outros, 0) as so, coalesce(e.minimo, 0) as mn,
        coalesce(vend.q, 0) as vq, u.fornecedor,
        -- Sem entrada registrada (estoque só da contagem), estima pelo custo médio.
        coalesce(u.custo_unitario, cm.custo) as ultimo_custo
      from public.variacoes va
      join public.produtos pr on pr.id = va.produto_id
      left join public.marcas ma on ma.id = pr.marca_id
      left join public.variacoes_estoque e on e.variacao_id = va.id
      left join sal on sal.variacao_id = va.id
      left join vend on vend.variacao_id = va.id
      left join plataforma.ultima_entrada_loja(v_loja) u on u.variacao_id = va.id
      left join public.variacoes_custo cm on cm.variacao_id = va.id
      where va.loja_id = v_loja and va.ativo and pr.ativo and pr.tipo <> 'kit'
        and (v_marca is null or pr.marca_id = v_marca)
        and (v_tipo is null or pr.tipo = v_tipo)
        and (v_genero is null or pr.genero = v_genero)
        and (v_fornecedor is null or lower(u.fornecedor) = lower(v_fornecedor))
    ),
    calc as (
      select b.*, round(b.vq::numeric / v_base, 3) as venda_dia,
        greatest(ceil(b.vq::numeric / v_base * v_cob)::int + b.mn - b.sl, 0) as nec
      from base b
    )
    select jsonb_agg(jsonb_build_object(
      'variacao_id', c.id,
      'produto_id', c.produto_id,
      'produto', c.produto,
      'variacao', c.variacao,
      'codigo', c.codigo,
      'marca', c.marca,
      'saldo_loja', c.sl,
      'saldo_outros', c.so,
      'minimo', c.mn,
      'vendidos', c.vq,
      'venda_dia', c.venda_dia,
      'cobertura_atual', case when c.venda_dia > 0 then floor(greatest(c.sl + c.so, 0) / c.venda_dia)::int end,
      'sugerido', c.nec,
      'transferir', least(c.nec, c.so),
      'comprar', c.nec - least(c.nec, c.so),
      'abaixo_minimo', (c.sl + c.so) < c.mn,
      'fornecedor', c.fornecedor,
      'ultimo_custo', c.ultimo_custo
    ) order by c.fornecedor nulls last, c.produto, c.variacao)
    from calc c
    where c.nec > 0
  ), '[]'::jsonb);
end;
$$;

-- Fornecedores da loja (das entradas), para o filtro dos relatórios.
create or replace function public.fornecedores_loja()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select plataforma.exigir_papel(array['dono', 'gerente'], 'Os relatórios são de dono e gerente.');
  select coalesce(array_agg(distinct x.fornecedor order by x.fornecedor), '{}')
  from (select nullif(trim(e.fornecedor), '') as fornecedor from public.entradas e
        where e.loja_id = plataforma.loja_atual() and e.estado = 'confirmada') x
  where x.fornecedor is not null
$$;

-- ---------------------------------------------------------------------------
-- Execução: authenticated chama; anon nenhuma.
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.relatorio_valor_estoque(jsonb)',
    'public.relatorio_giro(date, date, jsonb)',
    'public.sugestao_recompra(int, int, jsonb)',
    'public.fornecedores_loja()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
