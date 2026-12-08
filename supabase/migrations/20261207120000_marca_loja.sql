-- Marca da loja no app do gestor (M13): cor principal e cor de destaque. O logo já existe (lojas.logo_path).
-- Cada loja tem a sua; sem cor, o app usa o visual da Kynovia.

alter table public.lojas
  add column cor_marca text check (cor_marca ~ '^#[0-9a-f]{6}$'),
  add column cor_destaque text check (cor_destaque ~ '^#[0-9a-f]{6}$');

-- Só o dono muda as cores. Vazio volta ao padrão da Kynovia.
create or replace function public.salvar_marca_loja(p_cor text, p_destaque text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cor text := nullif(lower(trim(coalesce(p_cor, ''))), '');
  v_destaque text := nullif(lower(trim(coalesce(p_destaque, ''))), '');
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono muda as cores da loja.');
  if v_cor !~ '^#[0-9a-f]{6}$' or v_destaque !~ '^#[0-9a-f]{6}$' then
    raise exception 'Use uma cor no formato #RRGGBB.' using errcode = 'P0001', hint = 'cor_invalida';
  end if;
  update public.lojas set cor_marca = v_cor, cor_destaque = v_destaque, atualizada_em = now()
  where id = plataforma.loja_atual();
end;
$$;
revoke all on function public.salvar_marca_loja(text, text) from public, anon;
grant execute on function public.salvar_marca_loja(text, text) to authenticated;

-- Marca para o manifesto e o ícone do app, que o celular busca sem sessão. Só o servidor chama.
-- Devolve só o que já é público: nome, logo e cores.
create or replace function public.marca_loja(p_loja uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('nome', l.nome, 'logo_path', l.logo_path, 'cor_marca', l.cor_marca, 'cor_destaque', l.cor_destaque)
  from public.lojas l where l.id = p_loja
$$;
revoke all on function public.marca_loja(uuid) from public, anon, authenticated;
grant execute on function public.marca_loja(uuid) to service_role;
