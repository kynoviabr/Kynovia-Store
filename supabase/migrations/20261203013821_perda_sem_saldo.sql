-- Mudança de regra do M3 (02/12/2026): a perda aprovada baixa o estoque mesmo sem saldo,
-- como a venda. O produto quebrado existe; quem está errado é o saldo (ex.: vendas antes da
-- contagem inicial), e ele se acerta na contagem ou num ajuste. Continua bloqueada sem custo.

create or replace function public.decidir_perda(p_id uuid, p_aprovar boolean, p_motivo_recusa text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perda public.perdas;
  v_custo numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente aprovam ou recusam perdas.');
  select * into v_perda from public.perdas x where x.id = p_id and x.loja_id = plataforma.loja_atual() for update;
  if v_perda.id is null then
    raise exception 'Perda não encontrada.' using errcode = 'P0001', hint = 'perda_invalida';
  end if;
  if v_perda.estado <> 'pendente' then
    raise exception 'Esta perda já foi decidida.' using errcode = 'P0001', hint = 'perda_decidida';
  end if;
  if v_perda.registrada_por = auth.uid() and plataforma.papel_atual() <> 'dono' then
    raise exception 'Quem registrou a perda não pode aprovar nem recusar. Peça ao dono ou a outro gerente.'
      using errcode = '42501', hint = 'propria_perda';
  end if;

  if not p_aprovar then
    if length(trim(coalesce(p_motivo_recusa, ''))) < 3 then
      raise exception 'Informe o motivo da recusa.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
    end if;
    update public.perdas
    set estado = 'recusada', decidida_por = auth.uid(), decidida_em = now(), motivo_recusa = left(trim(p_motivo_recusa), 300)
    where id = p_id;
    return;
  end if;

  select c.custo into v_custo from public.variacoes_custo c where c.variacao_id = v_perda.variacao_id;
  if v_custo is null then
    raise exception 'Cadastre o custo do produto antes de aprovar a perda.' using errcode = 'P0001', hint = 'sem_custo';
  end if;
  perform plataforma.movimentar(v_perda.variacao_id, v_perda.local_id, 'perda', -v_perda.quantidade, 'perda', p_id,
    v_perda.motivo, true);
  insert into public.perdas_valores (perda_id, tenant_id, loja_id, custo_unitario, valor_total, competencia)
  values (p_id, v_perda.tenant_id, v_perda.loja_id, v_custo, v_custo * v_perda.quantidade,
    date_trunc('month', now() at time zone 'America/Sao_Paulo')::date);
  update public.perdas set estado = 'aprovada', decidida_por = auth.uid(), decidida_em = now() where id = p_id;
end;
$$;
