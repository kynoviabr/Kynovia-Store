-- Estoque: filtro por gênero (feminino, masculino, compartilhável) na lista de saldos.
-- Mesma função de antes, com o parâmetro opcional p_genero. Sem ele, o resultado não muda.
-- A assinatura muda, então a versão antiga sai para não haver duas funções com o mesmo nome.

drop function if exists public.buscar_estoque(text, uuid, text, text, int, int);

create or replace function public.buscar_estoque(
  p_termo text default null,
  p_marca uuid default null,
  p_tipo text default null,
  p_situacao text default 'todos',
  p_genero text default null,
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
      and (p_genero is null or p.genero = p_genero)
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

revoke all on function public.buscar_estoque(text, uuid, text, text, text, int, int) from public, anon;
grant execute on function public.buscar_estoque(text, uuid, text, text, text, int, int) to authenticated;
