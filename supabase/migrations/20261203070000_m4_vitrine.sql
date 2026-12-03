-- M4: Vitrine. Catálogo com cara de loja virtual, mais vendidos primeiro, e carrinho guardado no banco
-- para a venda montada no salão chegar ao caixa. Especificação em docs/modulos/m4-vitrine.md.
--
--   public.carrinhos        -> venda em montagem: uma por pessoa; pode ser mandada para o caixa
--   public.carrinhos_itens  -> tamanho e quantidade (o preço é lido na hora, no PDV)
--
-- A finalização da venda passa a apagar o carrinho de origem (p ->> 'carrinho_id').

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.carrinhos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  dono_id uuid not null references auth.users (id) on delete cascade,
  vendedor_id uuid references public.vendedores (id) on delete set null,
  estado text not null default 'montando' check (estado in ('montando', 'enviado', 'em_uso')),
  referencia text check (referencia is null or length(referencia) <= 60),
  enviado_em timestamptz,
  puxado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  -- Some no fim do dia (horário de São Paulo) se não virar venda.
  expira_em timestamptz not null
);
create unique index carrinhos_um_montando on public.carrinhos (loja_id, dono_id) where estado = 'montando';
create index carrinhos_loja_estado on public.carrinhos (loja_id, estado, expira_em);
create index carrinhos_tenant on public.carrinhos (tenant_id);
create index carrinhos_dono on public.carrinhos (dono_id);
create index carrinhos_vendedor on public.carrinhos (vendedor_id);
create index carrinhos_puxado_por on public.carrinhos (puxado_por);

create table public.carrinhos_itens (
  id bigint generated always as identity primary key,
  carrinho_id uuid not null references public.carrinhos (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  variacao_id uuid not null references public.variacoes (id) on delete cascade,
  quantidade int not null check (quantidade between 1 and 999),
  incluido_em timestamptz not null default now(),
  unique (carrinho_id, variacao_id)
);
create index carrinhos_itens_variacao on public.carrinhos_itens (variacao_id);
create index carrinhos_itens_tenant on public.carrinhos_itens (tenant_id);
create index carrinhos_itens_loja on public.carrinhos_itens (loja_id);

revoke all on public.carrinhos, public.carrinhos_itens from anon, authenticated;
grant select on public.carrinhos, public.carrinhos_itens to authenticated;

alter table public.carrinhos enable row level security;
alter table public.carrinhos_itens enable row level security;

-- Cada pessoa lê o próprio carrinho; os enviados e em uso ficam visíveis para a equipe da loja.
create policy "carrinhos: dono ou enviados da loja" on public.carrinhos
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (dono_id = (select auth.uid()) or estado <> 'montando'));
create policy "carrinhos_itens: segue o carrinho" on public.carrinhos_itens
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and exists (select 1 from public.carrinhos c where c.id = carrinho_id));

-- ---------------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------------

-- Saldo de uma variação no local de venda da loja. Kit: quantos kits os componentes montam.
create or replace function plataforma.saldo_venda(p_variacao uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  with lv as (select l.id from public.locais_estoque l where l.loja_id = plataforma.loja_atual() and l.vende)
  select case when p.tipo = 'kit' then (
    select coalesce(min(coalesce(s.quantidade, 0) / k.quantidade), 0)::int
    from public.kits_componentes k
    left join public.saldos s on s.variacao_id = k.variacao_id and s.local_id = (select id from lv)
    where k.kit_variacao_id = v.id
  ) else (
    select coalesce(sum(s.quantidade), 0)::int from public.saldos s
    where s.variacao_id = v.id and s.local_id = (select id from lv)
  ) end
  from public.variacoes v join public.produtos p on p.id = v.produto_id
  where v.id = p_variacao;
$$;
revoke all on function plataforma.saldo_venda(uuid) from public, anon, authenticated;

-- Fim do dia de hoje em São Paulo.
create or replace function plataforma.fim_do_dia()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (((now() at time zone 'America/Sao_Paulo')::date + 1)::timestamp at time zone 'America/Sao_Paulo');
$$;

-- ---------------------------------------------------------------------------
-- Vitrine
-- ---------------------------------------------------------------------------

-- Uma página de 24 cartões, já filtrada e ordenada. Filtros (todos opcionais):
-- q, marca, tipo, genero, concentracao, volume (ate30, 31a60, 61a100, mais100), preco_min, preco_max,
-- estoque (true), ordem (vendidos, menor_preco, maior_preco, az).
create or replace function public.vitrine(p jsonb, p_pagina int default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_tenant uuid;
  v_texto text := nullif(plataforma.sem_acento(trim(coalesce(p ->> 'q', ''))), '');
  v_codigo text := nullif(regexp_replace(coalesce(p ->> 'q', ''), '\s', '', 'g'), '');
  v_marca uuid := case when coalesce(p ->> 'marca', '') ~ '^[0-9a-f-]{36}$' then (p ->> 'marca')::uuid end;
  v_tipo text := nullif(p ->> 'tipo', '');
  v_genero text := nullif(p ->> 'genero', '');
  v_conc text := nullif(p ->> 'concentracao', '');
  v_volume text := nullif(p ->> 'volume', '');
  v_min numeric := plataforma.ler_numero(nullif(p ->> 'preco_min', ''));
  v_max numeric := plataforma.ler_numero(nullif(p ->> 'preco_max', ''));
  v_estoque boolean := coalesce((p ->> 'estoque')::boolean, false);
  v_ordem text := coalesce(nullif(p ->> 'ordem', ''), 'vendidos');
  v_pagina int := greatest(coalesce(p_pagina, 0), 0);
  v_itens jsonb;
  v_total int;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver a vitrine.');
  v_loja := plataforma.loja_atual();
  v_tenant := plataforma.tenant_atual();

  with vendidos as (
    -- Unidades vendidas por produto em 90 dias, sem canceladas e menos as devolvidas.
    select va.produto_id, sum(i.quantidade - coalesce(d.qtd, 0)) as qtd
    from public.vendas v
    join public.vendas_itens i on i.venda_id = v.id
    join public.variacoes va on va.id = i.variacao_id
    left join (select di.venda_item_id, sum(di.quantidade) as qtd from public.devolucoes_itens di
               where di.loja_id = v_loja group by di.venda_item_id) d on d.venda_item_id = i.id
    where v.loja_id = v_loja and v.estado = 'concluida' and v.criada_em >= now() - interval '90 days'
    group by va.produto_id
  ),
  variacoes as (
    select va.id, va.produto_id, va.nome, va.volume, va.unidade, va.ean, va.codigo, va.preco_venda,
      plataforma.saldo_venda(va.id) as saldo
    from public.variacoes va
    where va.tenant_id = v_tenant and va.ativo and va.preco_venda is not null
  ),
  produtos as (
    select pr.id, pr.nome, pr.tipo, pr.concentracao, pr.genero, pr.descricao, pr.foto_path, pr.criado_em, pr.busca,
      m.nome as marca,
      coalesce(vd.qtd, 0) as vendidos,
      min(va.preco_venda) as menor_preco,
      bool_or(va.saldo > 0) as tem_estoque,
      jsonb_agg(jsonb_build_object(
        'id', va.id, 'nome', va.nome, 'volume', va.volume, 'unidade', va.unidade, 'preco', va.preco_venda,
        'saldo', case when va.saldo <= 0 then 0 when va.saldo <= 2 then 1 else 2 end
      ) order by va.volume nulls last, va.preco_venda, va.nome) as tamanhos,
      bool_or(v_codigo is not null and (va.ean = v_codigo or lower(va.codigo) = lower(v_codigo))) as exato,
      bool_or(
        (v_volume is null or (va.unidade = 'ml' and case v_volume
          when 'ate30' then va.volume <= 30 when '31a60' then va.volume > 30 and va.volume <= 60
          when '61a100' then va.volume > 60 and va.volume <= 100 when 'mais100' then va.volume > 100 else true end))
        and (v_min is null or va.preco_venda >= v_min)
        and (v_max is null or va.preco_venda <= v_max)
      ) as passa_tamanho
    from public.produtos pr
    join variacoes va on va.produto_id = pr.id
    left join public.marcas m on m.id = pr.marca_id
    left join vendidos vd on vd.produto_id = pr.id
    where pr.tenant_id = v_tenant and pr.ativo
    group by pr.id, m.nome, vd.qtd
  ),
  -- Selo "Mais vendido": os 12 primeiros da ordem padrão, sem filtro.
  top as (
    select x.id from produtos x where x.vendidos > 0 order by x.vendidos desc, x.criado_em desc, x.id limit 12
  ),
  filtrados as (
    select x.*, x.id in (select id from top) as mais_vendido,
      case when v_texto is null then 0
        else greatest(extensions.similarity(x.busca, v_texto), case when x.busca like '%' || v_texto || '%' then 0.5 else 0 end) end as relevancia
    from produtos x
    where x.passa_tamanho
      and (v_marca is null or exists (select 1 from public.produtos p2 where p2.id = x.id and p2.marca_id = v_marca))
      and (v_tipo is null or x.tipo = v_tipo)
      and (v_genero is null or x.genero = v_genero)
      and (v_conc is null or x.concentracao = v_conc)
      and (not v_estoque or x.tem_estoque)
      and (v_texto is null or x.exato or x.busca like '%' || v_texto || '%' or extensions.similarity(x.busca, v_texto) > 0.3)
  )
  select count(*)::int,
    coalesce(jsonb_agg(jsonb_build_object(
      'id', f.id, 'nome', f.nome, 'marca', f.marca, 'tipo', f.tipo, 'concentracao', f.concentracao, 'genero', f.genero,
      'descricao', f.descricao, 'foto_path', f.foto_path, 'mais_vendido', f.mais_vendido, 'esgotado', not f.tem_estoque,
      'exato', f.exato, 'tamanhos', f.tamanhos
    ) order by f.ordem) filter (where f.ordem > v_pagina * 24 and f.ordem <= (v_pagina + 1) * 24), '[]'::jsonb)
  into v_total, v_itens
  from (
    select y.*, row_number() over (order by
      not y.tem_estoque,
      y.exato desc,
      case when v_ordem = 'menor_preco' then y.menor_preco end asc nulls last,
      case when v_ordem = 'maior_preco' then y.menor_preco end desc nulls last,
      case when v_ordem = 'az' then lower(coalesce(y.marca || ' ', '') || y.nome) end asc nulls last,
      y.relevancia desc,
      y.vendidos desc,
      y.criado_em desc,
      y.id
    ) as ordem
    from filtrados y
  ) f;

  return jsonb_build_object('itens', v_itens, 'total', v_total, 'tem_mais', v_total > (v_pagina + 1) * 24);
end;
$$;

-- ---------------------------------------------------------------------------
-- Carrinho
-- ---------------------------------------------------------------------------

-- O carrinho em montagem de quem está usando, com itens, preço atual e total.
create or replace function public.carrinho_atual()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  select c.id into v_id from public.carrinhos c
  where c.loja_id = plataforma.loja_atual() and c.dono_id = auth.uid() and c.estado = 'montando' and c.expira_em > now();
  if v_id is null then
    return null;
  end if;
  return plataforma.resumo_carrinho(v_id);
end;
$$;

create or replace function plataforma.resumo_carrinho(p_carrinho uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', i.id, 'variacao_id', i.variacao_id, 'quantidade', i.quantidade, 'preco', va.preco_venda,
        'descricao', concat_ws(' · ', m.nome, pr.nome, va.nome)
      ) order by i.incluido_em)
      from public.carrinhos_itens i
      join public.variacoes va on va.id = i.variacao_id
      join public.produtos pr on pr.id = va.produto_id
      left join public.marcas m on m.id = pr.marca_id
      where i.carrinho_id = c.id), '[]'::jsonb),
    'unidades', coalesce((select sum(i.quantidade) from public.carrinhos_itens i where i.carrinho_id = c.id), 0),
    'total', coalesce((select sum(i.quantidade * va.preco_venda) from public.carrinhos_itens i
                       join public.variacoes va on va.id = i.variacao_id where i.carrinho_id = c.id), 0)
  )
  from public.carrinhos c where c.id = p_carrinho;
$$;
revoke all on function plataforma.resumo_carrinho(uuid) from public, anon, authenticated;

-- Inclui um tamanho no carrinho de quem está usando (cria o carrinho se preciso). Incluir de novo soma.
create or replace function public.carrinho_incluir(p_variacao uuid, p_quantidade int default 1)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_tenant uuid;
  v_id uuid;
  v_qtd int := coalesce(p_quantidade, 1);
  v_atual int;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  v_loja := plataforma.loja_atual();
  v_tenant := plataforma.tenant_atual();
  if plataforma.caixa_aberto() is null then
    raise exception 'Abra o caixa para vender.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  if v_qtd < 1 or v_qtd > 99 then
    raise exception 'Quantidade inválida.' using errcode = 'P0001', hint = 'quantidade_invalida';
  end if;
  if not exists (
    select 1 from public.variacoes va join public.produtos pr on pr.id = va.produto_id
    where va.id = p_variacao and va.tenant_id = v_tenant and va.ativo and pr.ativo and va.preco_venda is not null
  ) then
    raise exception 'Produto inativo ou sem preço.' using errcode = 'P0001', hint = 'item_invalido';
  end if;

  -- Limpa os carrinhos vencidos da loja antes de criar outro.
  delete from public.carrinhos c where c.loja_id = v_loja and c.expira_em <= now();

  select c.id into v_id from public.carrinhos c
  where c.loja_id = v_loja and c.dono_id = auth.uid() and c.estado = 'montando' for update;
  if v_id is null then
    insert into public.carrinhos (tenant_id, loja_id, dono_id, vendedor_id, expira_em)
    values (v_tenant, v_loja, auth.uid(),
      (select vd.id from public.vendedores vd where vd.loja_id = v_loja and vd.usuario_id = auth.uid() and vd.ativo),
      plataforma.fim_do_dia())
    returning id into v_id;
  end if;

  select i.quantidade into v_atual from public.carrinhos_itens i where i.carrinho_id = v_id and i.variacao_id = p_variacao;
  if coalesce(v_atual, 0) + v_qtd > plataforma.saldo_venda(p_variacao) then
    raise exception 'Sem estoque na loja para incluir mais.' using errcode = 'P0001', hint = 'sem_estoque';
  end if;
  insert into public.carrinhos_itens (carrinho_id, tenant_id, loja_id, variacao_id, quantidade)
  values (v_id, v_tenant, v_loja, p_variacao, v_qtd)
  on conflict (carrinho_id, variacao_id) do update set quantidade = public.carrinhos_itens.quantidade + excluded.quantidade;
  update public.carrinhos set atualizado_em = now() where id = v_id;
  return plataforma.resumo_carrinho(v_id);
end;
$$;

-- Muda a quantidade de um item do próprio carrinho; zero tira o item.
create or replace function public.carrinho_alterar(p_item bigint, p_quantidade int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  select i.id, i.carrinho_id, i.variacao_id into v_item
  from public.carrinhos_itens i join public.carrinhos c on c.id = i.carrinho_id
  where i.id = p_item and c.loja_id = plataforma.loja_atual() and c.dono_id = auth.uid() and c.estado = 'montando'
  for update of i;
  if v_item.id is null then
    raise exception 'Item não encontrado.' using errcode = 'P0001', hint = 'item_invalido';
  end if;
  if coalesce(p_quantidade, 0) <= 0 then
    delete from public.carrinhos_itens where id = p_item;
  elsif p_quantidade > 99 then
    raise exception 'Quantidade inválida.' using errcode = 'P0001', hint = 'quantidade_invalida';
  elsif p_quantidade > plataforma.saldo_venda(v_item.variacao_id) then
    raise exception 'Sem estoque na loja para essa quantidade.' using errcode = 'P0001', hint = 'sem_estoque';
  else
    update public.carrinhos_itens set quantidade = p_quantidade where id = p_item;
  end if;
  update public.carrinhos set atualizado_em = now() where id = v_item.carrinho_id;
  return plataforma.resumo_carrinho(v_item.carrinho_id);
end;
$$;

create or replace function public.carrinho_limpar()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  delete from public.carrinhos c
  where c.loja_id = plataforma.loja_atual() and c.dono_id = auth.uid() and c.estado = 'montando';
end;
$$;

-- Manda o próprio carrinho para o caixa finalizar.
create or replace function public.carrinho_enviar(p_referencia text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  select c.id into v_id from public.carrinhos c
  where c.loja_id = plataforma.loja_atual() and c.dono_id = auth.uid() and c.estado = 'montando' and c.expira_em > now()
  for update;
  if v_id is null or not exists (select 1 from public.carrinhos_itens i where i.carrinho_id = v_id) then
    raise exception 'Inclua pelo menos um item antes de mandar.' using errcode = 'P0001', hint = 'sem_itens';
  end if;
  update public.carrinhos set estado = 'enviado', enviado_em = now(), atualizado_em = now(),
    referencia = nullif(left(trim(coalesce(p_referencia, '')), 60), '')
  where id = v_id;
  return v_id;
end;
$$;

-- Vendas esperando no caixa: os carrinhos enviados da loja que não venceram.
create or replace function public.carrinhos_enviados()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'referencia', c.referencia,
      'montado_por', coalesce(vd.nome, ul.nome, ul.email),
      'enviado_em', c.enviado_em,
      'resumo', plataforma.resumo_carrinho(c.id)
    ) order by c.enviado_em)
    from public.carrinhos c
    left join public.vendedores vd on vd.id = c.vendedor_id
    left join public.usuarios_loja ul on ul.loja_id = c.loja_id and ul.usuario_id = c.dono_id
    where c.loja_id = plataforma.loja_atual() and c.estado = 'enviado' and c.expira_em > now()
  ), '[]'::jsonb);
end;
$$;

-- Abre um carrinho no PDV: o próprio (montando) ou um enviado. Só um caixa por vez.
-- Devolve os itens no formato da busca do PDV, com saldo e preço atuais.
create or replace function public.carrinho_puxar(p_carrinho uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.carrinhos;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  select * into v_c from public.carrinhos c
  where c.id = p_carrinho and c.loja_id = plataforma.loja_atual() and c.expira_em > now() for update;
  if v_c.id is null or (v_c.estado = 'montando' and v_c.dono_id <> auth.uid()) then
    raise exception 'Esta venda não está mais disponível.' using errcode = 'P0001', hint = 'carrinho_invalido';
  end if;
  if v_c.estado = 'em_uso' and v_c.puxado_por <> auth.uid() then
    raise exception 'Outro caixa já abriu esta venda.' using errcode = 'P0001', hint = 'carrinho_em_uso';
  end if;
  update public.carrinhos set estado = 'em_uso', puxado_por = auth.uid(), atualizado_em = now() where id = v_c.id;
  return jsonb_build_object(
    'id', v_c.id,
    'vendedor_id', v_c.vendedor_id,
    'referencia', v_c.referencia,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', va.id, 'produto', pr.nome, 'marca', m.nome, 'variacao', va.nome, 'ean', va.ean, 'codigo', va.codigo,
        'preco', va.preco_venda, 'kit', pr.tipo = 'kit', 'saldo', plataforma.saldo_venda(va.id), 'saldo_outros', 0,
        'exato', false, 'quantidade', i.quantidade
      ) order by i.incluido_em)
      from public.carrinhos_itens i
      join public.variacoes va on va.id = i.variacao_id
      join public.produtos pr on pr.id = va.produto_id
      left join public.marcas m on m.id = pr.marca_id
      where i.carrinho_id = v_c.id and va.ativo and pr.ativo and va.preco_venda is not null), '[]'::jsonb)
  );
end;
$$;

-- Descarta um carrinho enviado (ou em uso pelo próprio caixa).
create or replace function public.carrinho_descartar(p_carrinho uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para vender.');
  delete from public.carrinhos c
  where c.id = p_carrinho and c.loja_id = plataforma.loja_atual()
    and (c.estado = 'enviado' or c.puxado_por = auth.uid() or c.dono_id = auth.uid());
  if not found then
    raise exception 'Esta venda não está mais disponível.' using errcode = 'P0001', hint = 'carrinho_invalido';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Venda: apaga o carrinho de origem.
-- ---------------------------------------------------------------------------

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
  v_credito numeric := 0;
  v_saldo_credito numeric;
  v_vendedor_usuario uuid;
  v_pct_comissao numeric;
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

  -- Vendedor (M6): o cadastro de vendedores da loja. Sem escolha, o vendedor ligado a quem está no caixa.
  v_vendedor := nullif(p ->> 'vendedor_id', '')::uuid;
  if v_vendedor is null then
    select vd.id into v_vendedor from public.vendedores vd
    where vd.loja_id = v_loja and vd.usuario_id = auth.uid() and vd.ativo;
  end if;
  select vd.usuario_id, coalesce(vd.percentual, lj.comissao_padrao) into v_vendedor_usuario, v_pct_comissao
  from public.vendedores vd join public.lojas lj on lj.id = vd.loja_id
  where vd.id = v_vendedor and vd.loja_id = v_loja and vd.ativo;
  if not found then
    raise exception 'Escolha o vendedor.' using errcode = 'P0001', hint = 'vendedor_invalido';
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
    elsif v_forma.tipo = 'credito_loja' then
      v_credito := v_credito + round(plataforma.ler_numero(v_pag ->> 'valor'), 2);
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

  -- M9: crédito do cliente. Trava o cliente para dois usos simultâneos não passarem do saldo.
  if v_credito > 0 then
    if v_cliente.id is null then
      raise exception 'Escolha o cliente para usar o crédito.' using errcode = 'P0001', hint = 'credito_sem_cliente';
    end if;
    perform 1 from public.clientes c where c.id = v_cliente.id for update;
    select coalesce(sum(cc.valor), 0) into v_saldo_credito from public.creditos_clientes cc where cc.cliente_id = v_cliente.id;
    if v_credito > v_saldo_credito then
      raise exception 'Crédito insuficiente. O saldo do cliente é %.', plataforma.brl(v_saldo_credito)
        using errcode = 'P0001', hint = 'credito_insuficiente';
    end if;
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
    id, tenant_id, loja_id, numero, caixa_id, local_id, cliente_id, vendedor_id, vendedor_usuario_id, comissao_percentual,
    registrada_por, subtotal, desconto_itens, desconto_venda, total, troco, desconto_liberado_por, aceita_email, cpf_nota
  ) values (
    v_id, v_tenant, v_loja, v_numero, v_caixa, v_local, v_cliente.id, v_vendedor, v_vendedor_usuario, v_pct_comissao,
    auth.uid(),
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

  if v_credito > 0 then
    insert into public.creditos_clientes (tenant_id, loja_id, cliente_id, valor, origem, referencia_id, quem)
    values (v_tenant, v_loja, v_cliente.id, -v_credito, 'venda', v_id, auth.uid());
  end if;

  -- Vitrine: a venda finalizada apaga o carrinho que a originou, na mesma transação.
  if coalesce(p ->> 'carrinho_id', '') ~ '^[0-9a-f-]{36}$' then
    delete from public.carrinhos c where c.id = (p ->> 'carrinho_id')::uuid and c.loja_id = v_loja;
  end if;

  return jsonb_build_object('id', v_id, 'numero', v_numero, 'total', v_total, 'troco', v_troco, 'avisos', v_avisos);
end;
$$;

-- ---------------------------------------------------------------------------
-- Execução: authenticated chama as funções do app; anon nenhuma.
-- ---------------------------------------------------------------------------

revoke all on function plataforma.fim_do_dia() from public, anon, authenticated;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.vitrine(jsonb, int)',
    'public.carrinho_atual()',
    'public.carrinho_incluir(uuid, int)',
    'public.carrinho_alterar(bigint, int)',
    'public.carrinho_limpar()',
    'public.carrinho_enviar(text)',
    'public.carrinhos_enviados()',
    'public.carrinho_puxar(uuid)',
    'public.carrinho_descartar(uuid)',
    'public.finalizar_venda(jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
