-- Correção do M3: entrada sem data usava o dia em UTC (current_date). Depois das 21h em
-- São Paulo isso já é o dia seguinte, e a entrada era recusada como "data futura".
-- Agora o dia padrão é o de São Paulo, o mesmo usado na comparação.

create or replace function public.registrar_entrada(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := plataforma.tenant_atual();
  v_loja uuid := plataforma.loja_atual();
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_local uuid;
  v_data date;
  v_item jsonb;
  v_indice int := 0;
  v_variacao uuid;
  v_qtd int;
  v_custo numeric;
  v_total numeric := 0;
  v_unidades int := 0;
  v_itens int;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente registram entrada.');
  if v_id is null then
    raise exception 'Entrada sem identificador. Recarregue a página.' using errcode = 'P0001', hint = 'sem_id';
  end if;
  if exists (select 1 from public.entradas e where e.id = v_id) then
    raise exception 'Esta entrada já foi registrada.' using errcode = 'P0001', hint = 'entrada_duplicada';
  end if;
  v_local := plataforma.local_da_loja(nullif(p ->> 'local_id', '')::uuid);
  v_data := coalesce(nullif(p ->> 'data', '')::date, (now() at time zone 'America/Sao_Paulo')::date);
  if v_data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'A data da entrada não pode ser futura.' using errcode = 'P0001', hint = 'data_futura';
  end if;
  v_itens := jsonb_array_length(coalesce(p -> 'itens', '[]'::jsonb));
  if v_itens = 0 then
    raise exception 'Adicione pelo menos um item.' using errcode = 'P0001', hint = 'sem_itens';
  end if;
  if v_itens > 500 then
    raise exception 'Uma entrada aceita até 500 itens.' using errcode = 'P0001', hint = 'itens_demais';
  end if;

  insert into public.entradas (id, tenant_id, loja_id, local_id, data, fornecedor, documento, observacao, criada_por)
  values (
    v_id, v_tenant, v_loja, v_local, v_data,
    nullif(trim(coalesce(p ->> 'fornecedor', '')), ''),
    nullif(trim(coalesce(p ->> 'documento', '')), ''),
    nullif(trim(coalesce(p ->> 'observacao', '')), ''),
    auth.uid()
  );

  for v_item in select * from jsonb_array_elements(p -> 'itens') loop
    v_variacao := nullif(v_item ->> 'variacao_id', '')::uuid;
    if not exists (
      select 1 from public.variacoes v where v.id = v_variacao and v.tenant_id = v_tenant and v.ativo
    ) then
      raise exception 'Produto inativo ou não encontrado.' using errcode = 'P0001', hint = 'variacao_invalida', detail = v_indice::text;
    end if;
    if exists (select 1 from public.entradas_itens i where i.entrada_id = v_id and i.variacao_id = v_variacao) then
      raise exception 'Produto repetido na entrada. Some as quantidades numa linha só.'
        using errcode = 'P0001', hint = 'item_repetido', detail = v_indice::text;
    end if;
    v_qtd := case when (v_item ->> 'quantidade') ~ '^\s*[0-9]{1,6}\s*$' then (v_item ->> 'quantidade')::int end;
    if v_qtd is null or v_qtd <= 0 then
      raise exception 'Quantidade inválida.' using errcode = 'P0001', hint = 'quantidade_invalida', detail = v_indice::text;
    end if;
    v_custo := plataforma.ler_numero(v_item ->> 'custo');
    if v_custo is null then
      select c.custo into v_custo from public.variacoes_custo c where c.variacao_id = v_variacao;
    end if;
    if v_custo is null or v_custo <= 0 then
      raise exception 'Informe o custo.' using errcode = 'P0001', hint = 'custo_obrigatorio', detail = v_indice::text;
    end if;
    v_custo := round(v_custo, 2);

    insert into public.entradas_itens (entrada_id, tenant_id, loja_id, variacao_id, quantidade, custo_unitario)
    values (v_id, v_tenant, v_loja, v_variacao, v_qtd, v_custo);
    perform plataforma.movimentar(v_variacao, v_local, 'entrada', v_qtd, 'entrada', v_id, null, false, v_custo);
    v_total := v_total + v_qtd * v_custo;
    v_unidades := v_unidades + v_qtd;
    v_indice := v_indice + 1;
  end loop;

  update public.entradas set total = v_total, itens = v_itens, unidades = v_unidades where id = v_id;
  return v_id;
end;
$$;
