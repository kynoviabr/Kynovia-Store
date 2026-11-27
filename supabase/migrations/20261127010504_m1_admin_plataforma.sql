-- M1: funções da área da equipe Kynovia (/plataforma).
-- Só dados da plataforma: nome do tenant, estado da loja e situação do convite
-- do dono. Nenhum dado de negócio do tenant sai daqui.

-- Lista as lojas para a equipe Kynovia.
create or replace function public.admin_listar_tenants()
returns table (
  tenant_id uuid,
  nome text,
  criado_em timestamptz,
  estado_loja text,
  etapa_concluida smallint,
  email_dono text,
  convite_dono text,
  convite_expira_em timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not plataforma.eh_admin_kynovia() then
    raise exception 'Acesso restrito à equipe Kynovia.' using errcode = '42501', hint = 'sem_permissao';
  end if;

  return query
  select
    t.id,
    coalesce(l.nome, t.nome),
    t.criado_em,
    coalesce(l.estado, 'aguardando_dono'),
    l.etapa_concluida,
    c.email,
    case
      when c.id is null then null
      when c.aceito_em is not null then 'aceito'
      when c.cancelado_em is not null then 'cancelado'
      when c.expira_em < now() then 'expirado'
      else 'pendente'
    end,
    c.expira_em
  from plataforma.tenants t
  left join public.lojas l on l.tenant_id = t.id
  -- Convite de dono mais recente de cada tenant.
  left join lateral (
    select cv.* from plataforma.convites cv
    where cv.tenant_id = t.id and cv.papel = 'dono'
    order by cv.criado_em desc
    limit 1
  ) c on true
  order by t.criado_em desc;
end;
$$;

-- Reenvia o convite do dono (novo token, novo prazo). Só antes de a loja existir:
-- depois disso, novos donos são convidados pelo próprio dono da loja.
create or replace function public.admin_reenviar_convite_dono(p_tenant uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_convite plataforma.convites;
begin
  if not plataforma.eh_admin_kynovia() then
    raise exception 'Acesso restrito à equipe Kynovia.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  if exists (select 1 from public.lojas where tenant_id = p_tenant) then
    raise exception 'Esta loja já tem dono. Novos donos são convidados pela própria loja.'
      using errcode = 'P0001', hint = 'loja_criada';
  end if;

  select * into v_convite from plataforma.convites c
  where c.tenant_id = p_tenant and c.papel = 'dono'
  order by c.criado_em desc
  limit 1;
  if not found then
    raise exception 'Convite do dono não encontrado.' using errcode = 'P0001', hint = 'nao_encontrado';
  end if;

  update plataforma.convites set cancelado_em = coalesce(cancelado_em, now())
  where id = v_convite.id and aceito_em is null;

  return plataforma.criar_convite(p_tenant, v_convite.email, 'dono') || jsonb_build_object('tenant_id', p_tenant);
end;
$$;

revoke all on function public.admin_listar_tenants(), public.admin_reenviar_convite_dono(uuid) from public, anon;
grant execute on function public.admin_listar_tenants(), public.admin_reenviar_convite_dono(uuid) to authenticated;
