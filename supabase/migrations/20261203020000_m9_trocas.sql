-- M9: trocas e devolução. Devolve itens de uma venda (lacrado volta ao estoque; com defeito
-- vira perda), abate fiado, gera crédito do cliente ou reembolso, e desconta a comissão.
--
-- Modelo:
--   public.devolucoes(_itens)  -> o que voltou de uma venda e para onde foi o valor
--   public.creditos_clientes   -> extrato do crédito do cliente (o saldo é a soma)
--   forma "Crédito da loja"    -> paga uma venda com o saldo do cliente
--
-- Funções do M3, M4 e M6 que mudam aqui (copiadas e ajustadas): provisionar_loja,
-- finalizar_venda, cancelar_venda, receber_fiado, pagar_comissao, esperado_caixa,
-- configurar_pdv, calcular_comissoes, resumo_comissoes, fechar_comissoes e buscar_clientes.

-- ---------------------------------------------------------------------------
-- Ajustes em tabelas existentes
-- ---------------------------------------------------------------------------

alter table public.lojas add column prazo_troca int not null default 30 check (prazo_troca between 0 and 365);

alter table public.formas_pagamento drop constraint formas_pagamento_tipo_check;
alter table public.formas_pagamento add constraint formas_pagamento_tipo_check
  check (tipo in ('dinheiro', 'pix', 'debito', 'credito', 'fiado', 'outro', 'credito_loja'));

insert into public.formas_pagamento (tenant_id, loja_id, nome, tipo, ativa)
select l.tenant_id, l.id, 'Crédito da loja', 'credito_loja', true
from public.lojas l
where not exists (select 1 from public.formas_pagamento f where f.loja_id = l.id and f.tipo = 'credito_loja');

create or replace function plataforma.provisionar_loja(p_tenant uuid, p_email_dono text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid;
  v_nome text;
begin
  select t.nome into v_nome from plataforma.tenants t where t.id = p_tenant;

  insert into public.lojas (tenant_id, nome, remetente_nome, email_resposta)
  values (p_tenant, v_nome, v_nome, p_email_dono)
  returning id into v_loja;

  insert into public.categorias_despesa (tenant_id, loja_id, nome)
  select p_tenant, v_loja, n
  from unnest(array[
    'Aluguel', 'Energia', 'Água', 'Internet e telefone', 'Salários', 'Comissões',
    'Impostos e taxas', 'Fornecedores', 'Tarifas de cartão', 'Embalagens',
    'Marketing', 'Manutenção', 'Outras despesas'
  ]) as n;

  insert into public.formas_pagamento (tenant_id, loja_id, nome, tipo, ativa)
  values
    (p_tenant, v_loja, 'Dinheiro', 'dinheiro', true),
    (p_tenant, v_loja, 'Pix', 'pix', true),
    (p_tenant, v_loja, 'Cartão de débito', 'debito', true),
    (p_tenant, v_loja, 'Cartão de crédito', 'credito', true),
    (p_tenant, v_loja, 'Fiado', 'fiado', false),
    (p_tenant, v_loja, 'Crédito da loja', 'credito_loja', true);

  -- M3: todo estoque começa no local "Loja", que é o padrão e o que vende.
  insert into public.locais_estoque (tenant_id, loja_id, nome, vende, padrao)
  values (p_tenant, v_loja, 'Loja', true, true);

  perform plataforma.registrar(p_tenant, 'loja.criada', v_loja::text);
  return v_loja;
end;
$$;


-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.devolucoes (
  id uuid primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  venda_id uuid not null references public.vendas (id) on delete restrict,
  cliente_id uuid references public.clientes (id) on delete restrict,
  caixa_id uuid not null references public.caixas (id) on delete restrict,
  valor_total numeric(12, 2) not null default 0,
  valor_fiado numeric(12, 2) not null default 0,
  valor_credito numeric(12, 2) not null default 0,
  valor_reembolsado numeric(12, 2) not null default 0,
  forma_reembolso_id uuid references public.formas_pagamento (id) on delete restrict,
  liberada_por uuid references auth.users (id) on delete set null,
  registrada_por uuid references auth.users (id) on delete set null,
  registrada_em timestamptz not null default now(),
  observacao text check (length(observacao) <= 300)
);
create index devolucoes_venda on public.devolucoes (venda_id);
create index devolucoes_loja_data on public.devolucoes (loja_id, registrada_em);
create index devolucoes_tenant on public.devolucoes (tenant_id);
create index devolucoes_cliente on public.devolucoes (cliente_id);
create index devolucoes_caixa on public.devolucoes (caixa_id);
create index devolucoes_forma on public.devolucoes (forma_reembolso_id);
create index devolucoes_liberada_por on public.devolucoes (liberada_por);
create index devolucoes_registrada_por on public.devolucoes (registrada_por);

create table public.devolucoes_itens (
  id bigint generated always as identity primary key,
  devolucao_id uuid not null references public.devolucoes (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  venda_item_id bigint not null references public.vendas_itens (id) on delete restrict,
  variacao_id uuid not null references public.variacoes (id) on delete restrict,
  quantidade int not null check (quantidade > 0),
  estado text not null check (estado in ('lacrado', 'defeito')),
  valor numeric(12, 2) not null check (valor >= 0),
  -- Custo unitário da venda original, para o DRE estornar o custo do que voltou ao estoque.
  custo_unitario numeric(12, 2)
);
create index devolucoes_itens_devolucao on public.devolucoes_itens (devolucao_id);
create index devolucoes_itens_venda_item on public.devolucoes_itens (venda_item_id);
create index devolucoes_itens_variacao on public.devolucoes_itens (variacao_id);
create index devolucoes_itens_tenant on public.devolucoes_itens (tenant_id);
create index devolucoes_itens_loja on public.devolucoes_itens (loja_id);

create table public.creditos_clientes (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  valor numeric(12, 2) not null check (valor <> 0),
  origem text not null check (origem in ('devolucao', 'venda', 'cancelamento', 'ajuste')),
  referencia_id uuid,
  observacao text check (length(observacao) <= 300),
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index creditos_clientes_cliente on public.creditos_clientes (cliente_id, quando desc);
create index creditos_clientes_tenant on public.creditos_clientes (tenant_id);
create index creditos_clientes_loja on public.creditos_clientes (loja_id);
create index creditos_clientes_quem on public.creditos_clientes (quem);

revoke all on public.devolucoes, public.devolucoes_itens, public.creditos_clientes from anon, authenticated;
grant select on public.devolucoes, public.devolucoes_itens, public.creditos_clientes to authenticated;

alter table public.devolucoes enable row level security;
alter table public.devolucoes_itens enable row level security;
alter table public.creditos_clientes enable row level security;

create policy "devolucoes: dono e gerente leem todas, caixa as que registrou" on public.devolucoes
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and ((select plataforma.papel_atual()) in ('dono', 'gerente') or registrada_por = (select auth.uid()))
  );
create policy "devolucoes_itens: segue a devolução" on public.devolucoes_itens
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and exists (select 1 from public.devolucoes d where d.id = devolucao_id));
create policy "creditos: membro lê" on public.creditos_clientes
  for select to authenticated using (tenant_id = (select plataforma.tenant_atual()));

-- ---------------------------------------------------------------------------
-- Funções que mudam: venda, cancelamento, fiado, comissão, caixa e configuração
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

  return jsonb_build_object('id', v_id, 'numero', v_numero, 'total', v_total, 'troco', v_troco, 'avisos', v_avisos);
end;
$$;


create or replace function public.cancelar_venda(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venda public.vendas;
  v_caixa uuid;
  v_item record;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente cancelam venda.');
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo do cancelamento.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  select * into v_venda from public.vendas v where v.id = p_id and v.loja_id = plataforma.loja_atual() for update;
  if v_venda.id is null then
    raise exception 'Venda não encontrada.' using errcode = 'P0001', hint = 'venda_invalida';
  end if;
  if v_venda.estado <> 'concluida' then
    raise exception 'Esta venda já foi cancelada.' using errcode = 'P0001', hint = 'venda_cancelada';
  end if;
  if (v_venda.criada_em at time zone 'America/Sao_Paulo')::date <> (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Venda de outro dia não é cancelada. Faça uma troca ou devolução.' using errcode = 'P0001', hint = 'outro_dia';
  end if;
  v_caixa := plataforma.caixa_aberto();
  if v_caixa is null then
    raise exception 'Abra o caixa para registrar o estorno.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  if exists (select 1 from public.fiados f where f.venda_id = p_id and f.recebido > 0) then
    raise exception 'O fiado desta venda já teve recebimento. Faça uma devolução.' using errcode = 'P0001', hint = 'fiado_recebido';
  end if;
  if exists (select 1 from public.devolucoes d where d.venda_id = p_id) then
    raise exception 'Esta venda já teve devolução. Faça outra devolução em vez de cancelar.' using errcode = 'P0001', hint = 'venda_com_devolucao';
  end if;
  update public.fiados set estado = 'cancelado' where venda_id = p_id;
  -- M9: o crédito usado na venda volta para o cliente.
  insert into public.creditos_clientes (tenant_id, loja_id, cliente_id, valor, origem, referencia_id, quem)
  select v_venda.tenant_id, v_venda.loja_id, v_venda.cliente_id, sum(vp.valor), 'cancelamento', p_id, auth.uid()
  from public.vendas_pagamentos vp
  where vp.venda_id = p_id and vp.tipo = 'credito_loja' and v_venda.cliente_id is not null
  having sum(vp.valor) > 0;

  for v_item in
    select k.variacao_id, i.quantidade * k.quantidade as qtd
    from public.vendas_itens i join public.kits_componentes k on k.kit_variacao_id = i.variacao_id
    where i.venda_id = p_id and i.kit
    union all
    select i.variacao_id, i.quantidade from public.vendas_itens i where i.venda_id = p_id and not i.kit
  loop
    perform plataforma.movimentar(v_item.variacao_id, v_venda.local_id, 'devolucao', v_item.qtd, 'venda', p_id,
      'Cancelamento da venda ' || v_venda.numero, true);
  end loop;

  update public.vendas set estado = 'cancelada', cancelada_por = auth.uid(), cancelada_em = now(),
    cancelada_caixa_id = v_caixa, motivo_cancelamento = left(trim(p_motivo), 300)
  where id = p_id;
end;
$$;


create or replace function public.receber_fiado(p_fiado uuid, p_forma uuid, p_valor numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fiado public.fiados;
  v_caixa uuid;
  v_forma record;
  v_valor numeric := round(coalesce(p_valor, 0), 2);
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para receber.');
  v_caixa := plataforma.caixa_aberto();
  if v_caixa is null then
    raise exception 'Abra o caixa para receber.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  select * into v_fiado from public.fiados f where f.id = p_fiado and f.loja_id = plataforma.loja_atual() for update;
  if v_fiado.id is null or v_fiado.estado <> 'aberto' then
    raise exception 'Este fiado não está em aberto.' using errcode = 'P0001', hint = 'fiado_fechado';
  end if;
  select f.id, f.tipo, f.taxa into v_forma from public.formas_pagamento f
  where f.id = p_forma and f.loja_id = plataforma.loja_atual() and f.ativa and f.tipo not in ('fiado', 'credito_loja');
  if v_forma.id is null then
    raise exception 'Escolha como o cliente pagou.' using errcode = 'P0001', hint = 'forma_invalida';
  end if;
  if v_valor <= 0 or v_valor > v_fiado.valor - v_fiado.recebido then
    raise exception 'Valor inválido. Em aberto: %.', plataforma.brl(v_fiado.valor - v_fiado.recebido)
      using errcode = 'P0001', hint = 'valor_invalido';
  end if;
  insert into public.fiados_recebimentos (fiado_id, tenant_id, loja_id, caixa_id, forma_id, tipo, valor, taxa, quem)
  values (p_fiado, v_fiado.tenant_id, v_fiado.loja_id, v_caixa, v_forma.id, v_forma.tipo, v_valor, v_forma.taxa, auth.uid());
  update public.fiados set recebido = recebido + v_valor,
    estado = case when recebido + v_valor >= valor then 'recebido' else 'aberto' end
  where id = p_fiado;
  return jsonb_build_object('restante', v_fiado.valor - v_fiado.recebido - v_valor);
end;
$$;


create or replace function public.pagar_comissao(p_mes date, p_vendedor uuid, p_forma uuid, p_data date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fechamento uuid;
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono registra o pagamento de comissão.');
  select f.id into v_fechamento from public.comissoes_fechamentos f
  where f.loja_id = plataforma.loja_atual() and f.mes = date_trunc('month', p_mes)::date;
  if v_fechamento is null then
    raise exception 'Feche o mês antes de registrar o pagamento.' using errcode = 'P0001', hint = 'mes_aberto';
  end if;
  if p_data is null or p_data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'A data do pagamento não pode ser futura.' using errcode = 'P0001', hint = 'data_invalida';
  end if;
  if not exists (select 1 from public.formas_pagamento f where f.id = p_forma and f.loja_id = plataforma.loja_atual() and f.tipo not in ('fiado', 'credito_loja')) then
    raise exception 'Escolha como foi pago.' using errcode = 'P0001', hint = 'forma_invalida';
  end if;
  update public.comissoes_vendedores set pago_em = p_data, pago_por = auth.uid(), forma_id = p_forma
  where fechamento_id = v_fechamento and vendedor_id = p_vendedor and pago_em is null and comissao > 0;
  if not found then
    raise exception 'Nada a pagar para este vendedor no mês, ou já foi pago.' using errcode = 'P0001', hint = 'nada_a_pagar';
  end if;
end;
$$;


create or replace function plataforma.esperado_caixa(p_caixa uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with c as (select * from public.caixas where id = p_caixa),
  lancamentos as (
    select vp.forma_id, vp.valor from public.vendas_pagamentos vp
      join public.vendas v on v.id = vp.venda_id where v.caixa_id = p_caixa
    union all
    select vp.forma_id, -vp.valor from public.vendas_pagamentos vp
      join public.vendas v on v.id = vp.venda_id where v.cancelada_caixa_id = p_caixa
    union all
    select fr.forma_id, fr.valor from public.fiados_recebimentos fr where fr.caixa_id = p_caixa
    union all
    -- M9: reembolso de devolução sai do caixa.
    select d.forma_reembolso_id, -d.valor_reembolsado from public.devolucoes d
    where d.caixa_id = p_caixa and d.valor_reembolsado > 0
  ),
  troco as (
    select coalesce(sum(v.troco), 0) as v from public.vendas v where v.caixa_id = p_caixa
  ),
  troco_estornado as (
    select coalesce(sum(v.troco), 0) as v from public.vendas v where v.cancelada_caixa_id = p_caixa
  ),
  movimentos as (
    select
      coalesce(sum(case when m.tipo = 'suprimento' then m.valor else 0 end), 0) as suprimento,
      coalesce(sum(case when m.tipo = 'sangria' then m.valor else 0 end), 0) as sangria
    from public.caixa_movimentos m where m.caixa_id = p_caixa
  ),
  por_forma as (
    select f.id, f.nome, f.tipo, coalesce(sum(l.valor), 0) as valor
    from public.formas_pagamento f
    join c on f.loja_id = c.loja_id
    left join lancamentos l on l.forma_id = f.id
    group by f.id, f.nome, f.tipo
  )
  select jsonb_build_object(
    'fundo', (select fundo from c),
    'suprimento', (select suprimento from movimentos),
    'sangria', (select sangria from movimentos),
    'troco', (select v from troco) - (select v from troco_estornado),
    'formas', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'tipo', tipo, 'valor', valor) order by nome)
      from por_forma where valor <> 0 or tipo = 'dinheiro'
    ), '[]'::jsonb),
    'dinheiro', (select fundo from c) + (select suprimento from movimentos) - (select sangria from movimentos)
      - ((select v from troco) - (select v from troco_estornado))
      + coalesce((select sum(valor) from por_forma where tipo = 'dinheiro'), 0)
  )
$$;


create or replace function public.configurar_pdv(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite numeric := plataforma.ler_numero(p ->> 'limite_desconto');
  v_taxa jsonb;
  v_valor numeric;
  v_prazo int;
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono configura o PDV.');
  if v_limite is null or v_limite < 0 or v_limite > 100 then
    raise exception 'O limite de desconto vai de 0 a 100%%.' using errcode = 'P0001', hint = 'limite_invalido';
  end if;
  update public.lojas set limite_desconto = round(v_limite, 2) where id = plataforma.loja_atual();
  -- M9: prazo de troca em dias.
  if p ? 'prazo_troca' then
    v_prazo := case when (p ->> 'prazo_troca') ~ '^\s*[0-9]{1,3}\s*$' then (p ->> 'prazo_troca')::int end;
    if v_prazo is null or v_prazo > 365 then
      raise exception 'O prazo de troca vai de 0 a 365 dias.' using errcode = 'P0001', hint = 'prazo_invalido';
    end if;
    update public.lojas set prazo_troca = v_prazo where id = plataforma.loja_atual();
  end if;
  for v_taxa in select * from jsonb_array_elements(coalesce(p -> 'taxas', '[]'::jsonb)) loop
    v_valor := coalesce(plataforma.ler_numero(v_taxa ->> 'taxa'), 0);
    if v_valor < 0 or v_valor > 100 then
      raise exception 'A taxa vai de 0 a 100%%.' using errcode = 'P0001', hint = 'taxa_invalida', detail = v_taxa ->> 'id';
    end if;
    update public.formas_pagamento set taxa = round(v_valor, 2)
    where id = (v_taxa ->> 'id')::uuid and loja_id = plataforma.loja_atual();
  end loop;
end;
$$;


-- Busca de clientes devolve também o saldo de crédito.
drop function public.buscar_clientes(text, int);
create function public.buscar_clientes(p_termo text, p_limite int default 10)
returns table (
  id uuid,
  nome text,
  telefone text,
  email text,
  cpf text,
  aceita_email boolean,
  fiado_aberto numeric,
  fiado_vencido boolean,
  credito numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (
    select
      nullif(plataforma.sem_acento(trim(coalesce(p_termo, ''))), '') as texto,
      nullif(regexp_replace(coalesce(p_termo, ''), '\D', '', 'g'), '') as digitos
  )
  select c.id, c.nome, c.telefone, c.email, c.cpf, c.aceita_email,
    coalesce((select sum(f.valor - f.recebido) from public.fiados f where f.cliente_id = c.id and f.estado = 'aberto'), 0),
    exists (
      select 1 from public.fiados f
      where f.cliente_id = c.id and f.estado = 'aberto' and f.vencimento < (now() at time zone 'America/Sao_Paulo')::date
    ),
    coalesce((select sum(cc.valor) from public.creditos_clientes cc where cc.cliente_id = c.id), 0)
  from public.clientes c, t
  where t.texto is null
    or c.busca like '%' || t.texto || '%'
    or (t.digitos is not null and length(t.digitos) >= 4 and (c.telefone like '%' || t.digitos || '%' or c.cpf = t.digitos))
  order by c.nome
  limit least(greatest(coalesce(p_limite, 10), 1), 100)
$$;

-- Comissão (M6) passa a descontar devoluções, no mês da devolução.
drop function plataforma.calcular_comissoes(uuid, date);
create function plataforma.calcular_comissoes(p_loja uuid, p_mes date)
returns table (vendedor_id uuid, vendas int, bruto numeric, descontos numeric, base numeric, devolucoes numeric, comissao numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with l as (select * from plataforma.limites_mes(p_mes)),
  v as (
    select v.vendedor_id, count(*)::int as vendas, sum(v.subtotal) as bruto, sum(v.desconto_itens + v.desconto_venda) as descontos,
      sum(v.total) as base, sum(round(v.total * v.comissao_percentual / 100, 2)) as comissao
    from public.vendas v, l
    where v.loja_id = p_loja and v.estado = 'concluida' and v.vendedor_id is not null
      and v.criada_em >= l.inicio and v.criada_em < l.fim
    group by v.vendedor_id
  ),
  d as (
    select v.vendedor_id, sum(di.valor) as devolucoes, sum(round(di.valor * v.comissao_percentual / 100, 2)) as comissao
    from public.devolucoes_itens di
    join public.devolucoes dv on dv.id = di.devolucao_id
    join public.vendas v on v.id = dv.venda_id, l
    where dv.loja_id = p_loja and v.vendedor_id is not null
      and dv.registrada_em >= l.inicio and dv.registrada_em < l.fim
    group by v.vendedor_id
  )
  select coalesce(v.vendedor_id, d.vendedor_id), coalesce(v.vendas, 0), coalesce(v.bruto, 0), coalesce(v.descontos, 0),
    coalesce(v.base, 0), coalesce(d.devolucoes, 0), coalesce(v.comissao, 0) - coalesce(d.comissao, 0)
  from v full join d on d.vendedor_id = v.vendedor_id
$$;
revoke all on function plataforma.calcular_comissoes(uuid, date) from public, anon, authenticated;

create or replace function public.resumo_comissoes(p_mes date)
returns table (
  vendedor_id uuid,
  nome text,
  percentual numeric,
  ativo boolean,
  vendas int,
  bruto numeric,
  descontos numeric,
  base numeric,
  devolucoes numeric,
  comissao numeric,
  fechado boolean,
  pago_em date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_mes date := date_trunc('month', p_mes)::date;
  v_fechamento uuid;
  v_padrao numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver comissões.');
  select f.id into v_fechamento from public.comissoes_fechamentos f where f.loja_id = v_loja and f.mes = v_mes;
  select lj.comissao_padrao into v_padrao from public.lojas lj where lj.id = v_loja;
  return query
  select vd.id, vd.nome, coalesce(vd.percentual, v_padrao), vd.ativo,
    coalesce(cv.vendas, c.vendas, 0), coalesce(cv.bruto, c.bruto, 0), coalesce(cv.descontos, c.descontos, 0),
    coalesce(cv.base, c.base, 0), coalesce(cv.devolucoes, c.devolucoes, 0), coalesce(cv.comissao, c.comissao, 0),
    v_fechamento is not null, cv.pago_em
  from public.vendedores vd
  left join plataforma.calcular_comissoes(v_loja, v_mes) c on v_fechamento is null and c.vendedor_id = vd.id
  left join public.comissoes_vendedores cv on cv.fechamento_id = v_fechamento and cv.vendedor_id = vd.id
  where vd.loja_id = v_loja
    and (vd.ativo or c.vendedor_id is not null or cv.vendedor_id is not null)
    and (plataforma.papel_atual() in ('dono', 'gerente') or vd.usuario_id = auth.uid())
  order by coalesce(cv.comissao, c.comissao, 0) desc, vd.nome;
end;
$$;

create or replace function public.fechar_comissoes(p_mes date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_mes date := date_trunc('month', p_mes)::date;
  v_id uuid;
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono fecha as comissões.');
  if v_mes > date_trunc('month', now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Não dá para fechar um mês que ainda não começou.' using errcode = 'P0001', hint = 'mes_futuro';
  end if;
  if exists (select 1 from public.comissoes_fechamentos f where f.loja_id = v_loja and f.mes = v_mes) then
    raise exception 'Este mês já foi fechado.' using errcode = 'P0001', hint = 'mes_fechado';
  end if;
  insert into public.comissoes_fechamentos (tenant_id, loja_id, mes, fechado_por)
  values (plataforma.tenant_atual(), v_loja, v_mes, auth.uid())
  returning id into v_id;
  insert into public.comissoes_vendedores (fechamento_id, vendedor_id, tenant_id, loja_id, vendas, bruto, descontos, base, devolucoes, comissao)
  select v_id, c.vendedor_id, plataforma.tenant_atual(), v_loja, c.vendas, c.bruto, c.descontos, c.base, c.devolucoes, c.comissao
  from plataforma.calcular_comissoes(v_loja, v_mes) c;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Troca e devolução
-- ---------------------------------------------------------------------------

-- Vendas para devolver: pelo número ou pelo cliente. Qualquer papel (o caixa não lê vendas
-- de caixas fechados pela RLS, então a busca passa por aqui).
create or replace function public.buscar_vendas_troca(p_numero int default null, p_cliente uuid default null)
returns table (id uuid, numero int, criada_em timestamptz, total numeric, cliente text, estado text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para fazer troca.');
  return query
  select v.id, v.numero, v.criada_em, v.total, c.nome, v.estado
  from public.vendas v
  left join public.clientes c on c.id = v.cliente_id
  where v.loja_id = plataforma.loja_atual()
    and ((p_numero is not null and v.numero = p_numero) or (p_cliente is not null and v.cliente_id = p_cliente))
  order by v.criada_em desc
  limit 20;
end;
$$;

-- Detalhe da venda para a tela de troca: itens, quanto ainda pode voltar e o valor de cada unidade.
create or replace function public.detalhe_troca(p_venda uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_venda public.vendas;
  v_fator numeric;
  v_prazo int;
  v_dias int;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para fazer troca.');
  select * into v_venda from public.vendas v where v.id = p_venda and v.loja_id = plataforma.loja_atual();
  if v_venda.id is null then
    return null;
  end if;
  select lj.prazo_troca into v_prazo from public.lojas lj where lj.id = v_venda.loja_id;
  v_dias := (now() at time zone 'America/Sao_Paulo')::date - (v_venda.criada_em at time zone 'America/Sao_Paulo')::date;
  v_fator := case when v_venda.subtotal - v_venda.desconto_itens > 0
    then v_venda.total / (v_venda.subtotal - v_venda.desconto_itens) else 0 end;
  return jsonb_build_object(
    'id', v_venda.id, 'numero', v_venda.numero, 'criada_em', v_venda.criada_em, 'total', v_venda.total,
    'estado', v_venda.estado, 'dias', v_dias, 'prazo', v_prazo, 'fora_prazo', v_dias > v_prazo,
    'cliente', (select jsonb_build_object('id', c.id, 'nome', c.nome, 'telefone', c.telefone, 'email', c.email)
                from public.clientes c where c.id = v_venda.cliente_id),
    'fiado_aberto', coalesce((select sum(f.valor - f.recebido) from public.fiados f where f.venda_id = v_venda.id and f.estado = 'aberto'), 0),
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', i.id, 'descricao', i.descricao, 'codigo', i.codigo, 'kit', i.kit, 'quantidade', i.quantidade,
        'devolvido', coalesce(d.qtd, 0), 'disponivel', i.quantidade - coalesce(d.qtd, 0),
        'valor_unitario', round(i.total / i.quantidade * v_fator, 2)
      ) order by i.id)
      from public.vendas_itens i
      left join (select di.venda_item_id, sum(di.quantidade)::int as qtd from public.devolucoes_itens di group by di.venda_item_id) d
        on d.venda_item_id = i.id
      where i.venda_id = v_venda.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Registra a devolução de uma vez.
-- p: {id, venda_id, cliente_id?, destino: credito | reembolso, forma_reembolso?, pin?, observacao?,
--     itens: [{item_id, quantidade, estado: lacrado | defeito}]}
-- Reenvio com o mesmo id devolve a devolução já gravada.
create or replace function public.registrar_devolucao(p jsonb)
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
  v_existente public.devolucoes;
  v_caixa uuid;
  v_venda public.vendas;
  v_prazo int;
  v_dias int;
  v_fator numeric;
  v_item jsonb;
  v_vi record;
  v_qtd int;
  v_ja int;
  v_estado text;
  v_valor numeric;
  v_total numeric := 0;
  v_itens jsonb := '[]'::jsonb;
  v_motivos text[] := '{}';
  v_liberou uuid;
  v_destino text := coalesce(nullif(p ->> 'destino', ''), 'credito');
  v_forma_id uuid;
  v_cliente uuid;
  v_fiado public.fiados;
  v_abate numeric := 0;
  v_resto numeric;
  v_credito numeric := 0;
  v_reembolso numeric := 0;
  v_di_id bigint;
  v_comp record;
  v_perda uuid;
  v_custo numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para fazer troca.');
  if v_id is null then
    raise exception 'Devolução sem identificador. Recarregue a página.' using errcode = 'P0001', hint = 'sem_id';
  end if;
  select * into v_existente from public.devolucoes d where d.id = v_id;
  if v_existente.id is not null then
    return jsonb_build_object('id', v_existente.id, 'valor', v_existente.valor_total, 'fiado', v_existente.valor_fiado,
      'credito', v_existente.valor_credito, 'reembolso', v_existente.valor_reembolsado, 'cliente_id', v_existente.cliente_id,
      'repetida', true);
  end if;

  v_caixa := plataforma.caixa_aberto();
  if v_caixa is null then
    raise exception 'Abra o caixa para fazer a troca.' using errcode = 'P0001', hint = 'caixa_fechado';
  end if;
  select * into v_venda from public.vendas v
  where v.id = nullif(p ->> 'venda_id', '')::uuid and v.loja_id = v_loja for update;
  if v_venda.id is null or v_venda.estado <> 'concluida' then
    raise exception 'Venda não encontrada ou cancelada.' using errcode = 'P0001', hint = 'venda_invalida';
  end if;

  select lj.prazo_troca into v_prazo from public.lojas lj where lj.id = v_loja;
  v_dias := (now() at time zone 'America/Sao_Paulo')::date - (v_venda.criada_em at time zone 'America/Sao_Paulo')::date;
  if v_dias > v_prazo then
    v_motivos := array_append(v_motivos, format('A venda tem %s dias e o prazo de troca é de %s.', v_dias, v_prazo));
  end if;
  v_fator := case when v_venda.subtotal - v_venda.desconto_itens > 0
    then v_venda.total / (v_venda.subtotal - v_venda.desconto_itens) else 0 end;

  -- 1ª passada: confere os itens e calcula o valor.
  if jsonb_array_length(coalesce(p -> 'itens', '[]'::jsonb)) = 0 then
    raise exception 'Escolha os itens que voltaram.' using errcode = 'P0001', hint = 'sem_itens';
  end if;
  for v_item in select * from jsonb_array_elements(p -> 'itens') loop
    v_qtd := case when (v_item ->> 'quantidade') ~ '^\s*[0-9]{1,4}\s*$' then (v_item ->> 'quantidade')::int end;
    if v_qtd is null or v_qtd = 0 then
      continue;
    end if;
    select i.id, i.variacao_id, i.kit, i.descricao, i.quantidade, i.total, c.custo_unitario into v_vi
    from public.vendas_itens i left join public.vendas_itens_custo c on c.item_id = i.id
    where i.id = (v_item ->> 'item_id')::bigint and i.venda_id = v_venda.id;
    if not found then
      raise exception 'Item não é desta venda.' using errcode = 'P0001', hint = 'item_invalido';
    end if;
    select coalesce(sum(di.quantidade), 0) into v_ja from public.devolucoes_itens di where di.venda_item_id = v_vi.id;
    if v_qtd > v_vi.quantidade - v_ja then
      raise exception 'Só restam % unidade(s) de % para devolver.', v_vi.quantidade - v_ja, v_vi.descricao
        using errcode = 'P0001', hint = 'quantidade_invalida', detail = v_vi.id::text;
    end if;
    v_estado := v_item ->> 'estado';
    if v_estado is null or v_estado not in ('lacrado', 'defeito') then
      raise exception 'Informe se % está lacrado ou com defeito.', v_vi.descricao using errcode = 'P0001', hint = 'estado_invalido';
    end if;
    if v_estado = 'defeito' and not ('Produto aberto com defeito.' = any (v_motivos)) then
      v_motivos := array_append(v_motivos, 'Produto aberto com defeito.');
    end if;
    v_valor := round(v_vi.total / v_vi.quantidade * v_qtd * v_fator, 2);
    v_total := v_total + v_valor;
    v_itens := v_itens || jsonb_build_object('item_id', v_vi.id, 'variacao_id', v_vi.variacao_id, 'kit', v_vi.kit,
      'quantidade', v_qtd, 'estado', v_estado, 'valor', v_valor, 'custo', v_vi.custo_unitario);
  end loop;
  if jsonb_array_length(v_itens) = 0 then
    raise exception 'Escolha os itens que voltaram.' using errcode = 'P0001', hint = 'sem_itens';
  end if;

  -- Para onde vai o valor: primeiro o fiado aberto da venda.
  select * into v_fiado from public.fiados f where f.venda_id = v_venda.id and f.estado = 'aberto' for update;
  if found then
    v_abate := least(v_total, v_fiado.valor - v_fiado.recebido);
  end if;
  v_resto := v_total - v_abate;

  if v_destino = 'reembolso' and v_resto > 0 then
    select f.id into v_forma_id from public.formas_pagamento f
    where f.id = nullif(p ->> 'forma_reembolso', '')::uuid and f.loja_id = v_loja and f.ativa
      and f.tipo not in ('fiado', 'credito_loja');
    if v_forma_id is null then
      raise exception 'Escolha como o valor foi devolvido.' using errcode = 'P0001', hint = 'forma_invalida';
    end if;
    v_motivos := array_append(v_motivos, 'Reembolso em dinheiro, Pix ou cartão.');
    v_reembolso := v_resto;
  elsif v_resto > 0 then
    v_cliente := coalesce(v_venda.cliente_id, nullif(p ->> 'cliente_id', '')::uuid);
    if v_cliente is null or not exists (select 1 from public.clientes c where c.id = v_cliente and c.tenant_id = v_tenant) then
      raise exception 'Escolha o cliente que vai receber o crédito.' using errcode = 'P0001', hint = 'sem_cliente';
    end if;
    v_credito := v_resto;
  end if;

  -- Liberação: fora do prazo, defeito ou reembolso. O caixa usa o PIN.
  if array_length(v_motivos, 1) > 0 then
    if v_papel in ('dono', 'gerente') then
      v_liberou := auth.uid();
    elsif nullif(p ->> 'pin', '') is null then
      raise exception '% Peça a liberação de dono ou gerente.', array_to_string(v_motivos, ' ')
        using errcode = 'P0001', hint = 'liberacao_necessaria';
    else
      v_liberou := plataforma.dono_ou_gerente_pelo_pin(p ->> 'pin');
      if v_liberou is null then
        raise exception 'PIN inválido.' using errcode = 'P0001', hint = 'pin_invalido';
      end if;
    end if;
  end if;

  insert into public.devolucoes (id, tenant_id, loja_id, venda_id, cliente_id, caixa_id, valor_total, valor_fiado,
    valor_credito, valor_reembolsado, forma_reembolso_id, liberada_por, registrada_por, observacao)
  values (v_id, v_tenant, v_loja, v_venda.id, coalesce(v_cliente, v_venda.cliente_id), v_caixa, v_total, v_abate,
    v_credito, v_reembolso, case when v_reembolso > 0 then v_forma_id end, v_liberou, auth.uid(),
    nullif(left(trim(coalesce(p ->> 'observacao', '')), 300), ''));

  -- 2ª passada: grava os itens e acerta o estoque.
  for v_item in select * from jsonb_array_elements(v_itens) loop
    v_qtd := (v_item ->> 'quantidade')::int;
    insert into public.devolucoes_itens (devolucao_id, tenant_id, loja_id, venda_item_id, variacao_id, quantidade, estado, valor, custo_unitario)
    values (v_id, v_tenant, v_loja, (v_item ->> 'item_id')::bigint, (v_item ->> 'variacao_id')::uuid, v_qtd,
      v_item ->> 'estado', (v_item ->> 'valor')::numeric, (v_item ->> 'custo')::numeric)
    returning id into v_di_id;

    for v_comp in
      select k.variacao_id, k.quantidade from public.kits_componentes k
      where (v_item ->> 'kit')::boolean and k.kit_variacao_id = (v_item ->> 'variacao_id')::uuid
      union all
      select (v_item ->> 'variacao_id')::uuid, 1 where not (v_item ->> 'kit')::boolean
    loop
      if v_item ->> 'estado' = 'lacrado' then
        perform plataforma.movimentar(v_comp.variacao_id, v_venda.local_id, 'devolucao', v_qtd * v_comp.quantidade,
          'venda', v_venda.id, 'Devolução da venda ' || v_venda.numero, true);
      else
        -- Com defeito: não volta ao estoque; vira perda já aprovada por quem liberou.
        v_perda := gen_random_uuid();
        select c.custo into v_custo from public.variacoes_custo c where c.variacao_id = v_comp.variacao_id;
        insert into public.perdas (id, tenant_id, loja_id, local_id, variacao_id, quantidade, motivo, observacao,
          estado, registrada_por, decidida_por, decidida_em)
        values (v_perda, v_tenant, v_loja, v_venda.local_id, v_comp.variacao_id, v_qtd * v_comp.quantidade, 'estragou',
          left('Devolvido com defeito na venda ' || v_venda.numero
            || coalesce(': ' || nullif(trim(coalesce(p ->> 'observacao', '')), ''), ''), 300),
          'aprovada', auth.uid(), coalesce(v_liberou, auth.uid()), now());
        insert into public.perdas_valores (perda_id, tenant_id, loja_id, custo_unitario, valor_total, competencia)
        values (v_perda, v_tenant, v_loja, coalesce(v_custo, 0), coalesce(v_custo, 0) * v_qtd * v_comp.quantidade,
          date_trunc('month', now() at time zone 'America/Sao_Paulo')::date);
      end if;
    end loop;
  end loop;

  -- Fiado: abate o aberto. Se zerar, fica recebido (ou cancelado, se nada tinha sido pago).
  if v_abate > 0 then
    if v_abate = v_fiado.valor - v_fiado.recebido then
      if v_fiado.recebido = 0 then
        update public.fiados set estado = 'cancelado' where id = v_fiado.id;
      else
        update public.fiados set valor = recebido, estado = 'recebido' where id = v_fiado.id;
      end if;
    else
      update public.fiados set valor = valor - v_abate where id = v_fiado.id;
    end if;
  end if;

  if v_credito > 0 then
    insert into public.creditos_clientes (tenant_id, loja_id, cliente_id, valor, origem, referencia_id, quem)
    values (v_tenant, v_loja, v_cliente, v_credito, 'devolucao', v_id, auth.uid());
  end if;

  return jsonb_build_object('id', v_id, 'valor', v_total, 'fiado', v_abate, 'credito', v_credito, 'reembolso', v_reembolso,
    'cliente_id', coalesce(v_cliente, v_venda.cliente_id),
    'saldo_credito', (select coalesce(sum(cc.valor), 0) from public.creditos_clientes cc where cc.cliente_id = coalesce(v_cliente, v_venda.cliente_id)));
end;
$$;

-- Ajuste manual do crédito do cliente. Só o dono, com motivo.
create or replace function public.ajustar_credito(p_cliente uuid, p_valor numeric, p_motivo text)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saldo numeric;
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono ajusta o crédito do cliente.');
  if p_valor is null or p_valor = 0 then
    raise exception 'Informe um valor diferente de zero.' using errcode = 'P0001', hint = 'valor_invalido';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo do ajuste.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  perform 1 from public.clientes c where c.id = p_cliente and c.tenant_id = plataforma.tenant_atual() for update;
  if not found then
    raise exception 'Cliente não encontrado.' using errcode = 'P0001', hint = 'cliente_invalido';
  end if;
  select coalesce(sum(cc.valor), 0) into v_saldo from public.creditos_clientes cc where cc.cliente_id = p_cliente;
  if v_saldo + p_valor < 0 then
    raise exception 'O ajuste deixaria o saldo negativo. Saldo atual: %.', plataforma.brl(v_saldo)
      using errcode = 'P0001', hint = 'saldo_negativo';
  end if;
  insert into public.creditos_clientes (tenant_id, loja_id, cliente_id, valor, origem, observacao, quem)
  values (plataforma.tenant_atual(), plataforma.loja_atual(), p_cliente, round(p_valor, 2), 'ajuste', left(trim(p_motivo), 300), auth.uid());
  return v_saldo + round(p_valor, 2);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.buscar_clientes(text, int)',
    'public.buscar_vendas_troca(int, uuid)',
    'public.detalhe_troca(uuid)',
    'public.registrar_devolucao(jsonb)',
    'public.ajustar_credito(uuid, numeric, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
