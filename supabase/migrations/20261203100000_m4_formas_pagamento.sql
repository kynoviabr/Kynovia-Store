-- M4: escolher as formas de pagamento que a loja aceita (Configuração do PDV).
-- Toda loja nasce com o Fiado desligado; até aqui não havia tela para ligá-lo.
-- Só o dono liga ou desliga. O Crédito da loja fica sempre ligado (as trocas do M9 usam).
-- Não deixa a loja sem nenhuma forma para receber.

create or replace function public.ativar_forma_pagamento(p_forma uuid, p_ativa boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_forma public.formas_pagamento;
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono escolhe as formas de pagamento.');
  select * into v_forma from public.formas_pagamento f where f.id = p_forma and f.loja_id = plataforma.loja_atual() for update;
  if v_forma.id is null then
    raise exception 'Forma de pagamento não encontrada.' using errcode = 'P0001', hint = 'forma_invalida';
  end if;
  if v_forma.tipo = 'credito_loja' and not coalesce(p_ativa, true) then
    raise exception 'O crédito da loja é usado nas trocas e fica sempre ligado.' using errcode = 'P0001', hint = 'forma_fixa';
  end if;
  if not coalesce(p_ativa, false) and not exists (
    select 1 from public.formas_pagamento f
    where f.loja_id = v_forma.loja_id and f.ativa and f.id <> v_forma.id and f.tipo not in ('fiado', 'credito_loja')
  ) then
    raise exception 'Deixe pelo menos uma forma para receber (dinheiro, Pix ou cartão).' using errcode = 'P0001', hint = 'ultima_forma';
  end if;
  update public.formas_pagamento set ativa = coalesce(p_ativa, false) where id = v_forma.id;
end;
$$;

revoke all on function public.ativar_forma_pagamento(uuid, boolean) from public, anon;
grant execute on function public.ativar_forma_pagamento(uuid, boolean) to authenticated;
