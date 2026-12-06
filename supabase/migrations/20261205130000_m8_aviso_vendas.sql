-- Aviso de vendas: cifrão na barra superior (docs/modulos/m8-aviso-vendas.md).
-- Conta as vendas concluídas desde a última vez que a pessoa abriu o cifrão, por pessoa e por loja.
-- Dono e gerente: todas as vendas, com valores. Caixa: só as dos colegas, sem valores.
-- Como no M3 e no M4: o app só lê; a escrita é por função do banco.

create table public.vendas_vistas (
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  visto_em timestamptz not null default now(),
  primary key (loja_id, usuario_id)
);
create index vendas_vistas_tenant on public.vendas_vistas (tenant_id);
create index vendas_vistas_usuario on public.vendas_vistas (usuario_id);

alter table public.vendas_vistas enable row level security;

create policy "vendas_vistas: cada um lê a sua" on public.vendas_vistas
  for select to authenticated
  using (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and usuario_id = (select auth.uid())
  );

revoke all on public.vendas_vistas from anon;
grant select on public.vendas_vistas to authenticated;

-- Desde quando contar: a última olhada ou, no primeiro acesso, o começo de hoje.
create or replace function plataforma.vendas_desde(p_loja uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select vv.visto_em from public.vendas_vistas vv where vv.loja_id = p_loja and vv.usuario_id = auth.uid()),
    ((now() at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo'
  )
$$;

revoke all on function plataforma.vendas_desde(uuid) from public, anon, authenticated;

-- Venda que conta para a pessoa: para o caixa, só a que ele não registrou nem vendeu.
create or replace function plataforma.venda_conta_para(p_caixa boolean, p_registrada_por uuid, p_vendedor_usuario uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not p_caixa
    or (p_registrada_por is distinct from auth.uid() and p_vendedor_usuario is distinct from auth.uid())
$$;

revoke all on function plataforma.venda_conta_para(boolean, uuid, uuid) from public, anon, authenticated;

-- Leve, para ser chamada a cada minuto: só o número.
create or replace function public.vendas_novas()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_caixa boolean;
  v_desde timestamptz;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver as vendas.');
  v_caixa := plataforma.papel_atual() = 'caixa';
  v_desde := plataforma.vendas_desde(v_loja);

  return jsonb_build_object(
    'novas', (
      select count(*)::int from public.vendas v
      where v.loja_id = v_loja and v.estado = 'concluida' and v.criada_em > v_desde
        and plataforma.venda_conta_para(v_caixa, v.registrada_por, v.vendedor_usuario_id)),
    'desde', v_desde
  );
end;
$$;

-- Lista do menu: resumo de hoje e as últimas 5 vendas. Caixa não recebe valores.
create or replace function public.vendas_recentes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_caixa boolean;
  v_desde timestamptz;
  v_inicio timestamptz := ((now() at time zone 'America/Sao_Paulo')::date)::timestamp at time zone 'America/Sao_Paulo';
  v_hoje jsonb;
  v_vendas jsonb;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver as vendas.');
  v_caixa := plataforma.papel_atual() = 'caixa';
  v_desde := plataforma.vendas_desde(v_loja);

  select jsonb_build_object('quantidade', count(*)::int)
    || case when v_caixa then '{}'::jsonb else jsonb_build_object('total', coalesce(sum(v.total), 0)) end
  into v_hoje
  from public.vendas v
  where v.loja_id = v_loja and v.estado = 'concluida' and v.criada_em >= v_inicio
    and plataforma.venda_conta_para(v_caixa, v.registrada_por, v.vendedor_usuario_id);

  select coalesce(jsonb_agg(x.item order by x.criada_em desc), '[]'::jsonb)
  into v_vendas
  from (
    select v.criada_em,
      jsonb_build_object(
        'id', v.id,
        'numero', v.numero,
        'vendedor', vd.nome,
        'criada_em', v.criada_em,
        'nova', v.criada_em > v_desde
      ) || case when v_caixa then '{}'::jsonb else jsonb_build_object('valor', v.total) end as item
    from public.vendas v
    left join public.vendedores vd on vd.id = v.vendedor_id
    where v.loja_id = v_loja and v.estado = 'concluida'
      and plataforma.venda_conta_para(v_caixa, v.registrada_por, v.vendedor_usuario_id)
    order by v.criada_em desc
    limit 5
  ) x;

  return jsonb_build_object('hoje', v_hoje, 'vendas', v_vendas, 'desde', v_desde);
end;
$$;

-- Ao abrir o cifrão: grava a última olhada com o horário do servidor.
create or replace function public.marcar_vendas_vistas()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver as vendas.');
  insert into public.vendas_vistas (tenant_id, loja_id, usuario_id, visto_em)
  values (plataforma.tenant_atual(), plataforma.loja_atual(), auth.uid(), now())
  on conflict (loja_id, usuario_id) do update set visto_em = excluded.visto_em;
end;
$$;

revoke all on function public.vendas_novas() from public, anon;
revoke all on function public.vendas_recentes() from public, anon;
revoke all on function public.marcar_vendas_vistas() from public, anon;
grant execute on function public.vendas_novas() to authenticated;
grant execute on function public.vendas_recentes() to authenticated;
grant execute on function public.marcar_vendas_vistas() to authenticated;
