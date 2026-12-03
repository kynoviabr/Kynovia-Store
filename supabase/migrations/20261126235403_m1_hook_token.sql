-- M1: hook de token (Custom Access Token).
-- Roda a cada emissão e renovação do token. Coloca no token:
--   tenant_id, loja_id, papel        -> do vínculo ativo em usuarios_loja
--   papel_plataforma = 'admin_kynovia' -> só para a equipe Kynovia com Google do domínio
-- Sem vínculo ativo, as claims saem do token: o app mostra "aguardando convite".
-- Como o hook relê o banco a cada renovação, troca de papel e remoção valem no
-- próximo acesso. As políticas de RLS ainda confirmam o vínculo no banco.
--
-- Ativação: local pelo supabase/config.toml. Em homologação e produção, no painel:
-- Authentication > Hooks > Custom Access Token > Postgres > plataforma.custom_access_token_hook

create or replace function plataforma.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (event ->> 'user_id')::uuid;
  v_claims jsonb := event -> 'claims';
  v_vinculo record;
  v_admin boolean;
begin
  -- Limpa claims antigas antes de recalcular.
  v_claims := v_claims - 'tenant_id' - 'loja_id' - 'papel' - 'papel_plataforma';

  select ul.tenant_id, ul.loja_id, ul.papel
    into v_vinculo
  from public.usuarios_loja ul
  where ul.usuario_id = v_usuario
    and ul.estado = 'ativo'
  limit 1;

  if found then
    v_claims := v_claims
      || jsonb_build_object(
           'tenant_id', v_vinculo.tenant_id,
           'loja_id', v_vinculo.loja_id,
           'papel', v_vinculo.papel
         );
  end if;

  select exists (
    select 1
    from plataforma.admins_kynovia a
    join auth.identities i on i.user_id = a.usuario_id and i.provider = 'google'
    join plataforma.configuracoes c on c.chave = 'dominio_admin'
    where a.usuario_id = v_usuario
      and lower(split_part(i.identity_data ->> 'email', '@', 2)) = lower(c.valor)
  ) into v_admin;

  if v_admin then
    v_claims := v_claims || jsonb_build_object('papel_plataforma', 'admin_kynovia');
  end if;

  return jsonb_build_object('claims', v_claims);
end;
$$;

revoke all on function plataforma.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function plataforma.custom_access_token_hook(jsonb) to supabase_auth_admin;
