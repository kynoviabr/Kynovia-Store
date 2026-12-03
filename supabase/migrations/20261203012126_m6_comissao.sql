-- M6: equipe e comissão. Cadastro de vendedores (com ou sem login), comissão por venda,
-- troca de vendedor com histórico, fechamento do mês e pagamento (que o DRE do M7 lê).
--
-- Modelo:
--   public.vendedores                -> quem vende: membro da equipe ou pessoa sem acesso
--   public.vendas.vendedor_id        -> passa a apontar para vendedores (o login fica em vendedor_usuario_id)
--   public.vendas.comissao_percentual-> percentual gravado na venda; mudar o cadastro não mexe no passado
--   public.vendas_vendedor_historico -> trocas de vendedor
--   public.comissoes_fechamentos     -> mês fechado
--   public.comissoes_vendedores      -> números congelados do mês e pagamento
--
-- Como no M3 e no M4: o app só lê; toda escrita é por função do banco.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

alter table public.lojas add column comissao_padrao numeric(5, 2) not null default 3
  check (comissao_padrao between 0 and 100);

create table public.vendedores (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 80),
  usuario_id uuid references auth.users (id) on delete set null,
  -- Sem percentual próprio, vale o padrão da loja.
  percentual numeric(5, 2) check (percentual between 0 and 100),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create unique index vendedores_usuario_unico on public.vendedores (loja_id, usuario_id) where usuario_id is not null;
create index vendedores_loja on public.vendedores (loja_id, nome);
create index vendedores_tenant on public.vendedores (tenant_id);
create index vendedores_usuario on public.vendedores (usuario_id);

-- Todo membro ativo da equipe vira vendedor.
insert into public.vendedores (tenant_id, loja_id, nome, usuario_id)
select u.tenant_id, u.loja_id, coalesce(nullif(trim(u.nome), ''), split_part(u.email, '@', 1)), u.usuario_id
from public.usuarios_loja u
where u.estado = 'ativo'
on conflict do nothing;

-- A venda passa a apontar para o vendedor; o login de quem vendeu fica guardado à parte.
alter table public.vendas rename column vendedor_id to vendedor_usuario_id;
alter index public.vendas_vendedor rename to vendas_vendedor_usuario;
alter table public.vendas add column vendedor_id uuid references public.vendedores (id) on delete restrict;
alter table public.vendas add column comissao_percentual numeric(5, 2) not null default 0;
update public.vendas v set
  vendedor_id = vd.id,
  comissao_percentual = coalesce(vd.percentual, lj.comissao_padrao)
from public.vendedores vd, public.lojas lj
where vd.loja_id = v.loja_id and vd.usuario_id = v.vendedor_usuario_id and lj.id = v.loja_id;
create index vendas_vendedor on public.vendas (vendedor_id, criada_em);

create table public.vendas_vendedor_historico (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  venda_id uuid not null references public.vendas (id) on delete cascade,
  vendedor_anterior uuid references public.vendedores (id) on delete set null,
  vendedor_novo uuid not null references public.vendedores (id) on delete restrict,
  motivo text not null check (length(trim(motivo)) between 3 and 300),
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index vendas_vendedor_historico_venda on public.vendas_vendedor_historico (venda_id);
create index vendas_vendedor_historico_tenant on public.vendas_vendedor_historico (tenant_id);
create index vendas_vendedor_historico_loja on public.vendas_vendedor_historico (loja_id);
create index vendas_vendedor_historico_anterior on public.vendas_vendedor_historico (vendedor_anterior);
create index vendas_vendedor_historico_novo on public.vendas_vendedor_historico (vendedor_novo);
create index vendas_vendedor_historico_quem on public.vendas_vendedor_historico (quem);

create table public.comissoes_fechamentos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  fechado_por uuid references auth.users (id) on delete set null,
  fechado_em timestamptz not null default now(),
  unique (loja_id, mes)
);
create index comissoes_fechamentos_tenant on public.comissoes_fechamentos (tenant_id);
create index comissoes_fechamentos_fechado_por on public.comissoes_fechamentos (fechado_por);

create table public.comissoes_vendedores (
  fechamento_id uuid not null references public.comissoes_fechamentos (id) on delete cascade,
  vendedor_id uuid not null references public.vendedores (id) on delete restrict,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  vendas int not null,
  bruto numeric(14, 2) not null,
  descontos numeric(14, 2) not null,
  base numeric(14, 2) not null,
  devolucoes numeric(14, 2) not null default 0,
  comissao numeric(14, 2) not null,
  pago_em date,
  pago_por uuid references auth.users (id) on delete set null,
  forma_id uuid references public.formas_pagamento (id) on delete restrict,
  primary key (fechamento_id, vendedor_id)
);
create index comissoes_vendedores_vendedor on public.comissoes_vendedores (vendedor_id);
create index comissoes_vendedores_tenant on public.comissoes_vendedores (tenant_id, pago_em);
create index comissoes_vendedores_loja on public.comissoes_vendedores (loja_id);
create index comissoes_vendedores_pago_por on public.comissoes_vendedores (pago_por);
create index comissoes_vendedores_forma on public.comissoes_vendedores (forma_id);

-- ---------------------------------------------------------------------------
-- Permissões e RLS: só leitura pelo app
-- ---------------------------------------------------------------------------

revoke all on public.vendedores, public.vendas_vendedor_historico, public.comissoes_fechamentos,
  public.comissoes_vendedores from anon, authenticated;
grant select on public.vendedores, public.vendas_vendedor_historico, public.comissoes_fechamentos,
  public.comissoes_vendedores to authenticated;

alter table public.vendedores enable row level security;
alter table public.vendas_vendedor_historico enable row level security;
alter table public.comissoes_fechamentos enable row level security;
alter table public.comissoes_vendedores enable row level security;

create policy "vendedores: membro lê" on public.vendedores
  for select to authenticated using (loja_id = (select plataforma.loja_atual()));

create policy "historico de vendedor: dono e gerente leem" on public.vendas_vendedor_historico
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

create policy "fechamentos: membro lê" on public.comissoes_fechamentos
  for select to authenticated using (loja_id = (select plataforma.loja_atual()));

-- O caixa vê só a própria linha.
create policy "comissoes: dono e gerente leem todas, vendedor a própria" on public.comissoes_vendedores
  for select to authenticated
  using (
    loja_id = (select plataforma.loja_atual())
    and (
      (select plataforma.papel_atual()) in ('dono', 'gerente')
      or exists (select 1 from public.vendedores vd where vd.id = vendedor_id and vd.usuario_id = (select auth.uid()))
    )
  );

-- ---------------------------------------------------------------------------
-- Membro novo vira vendedor; membro removido deixa de vender
-- ---------------------------------------------------------------------------

create or replace function plataforma.membro_vendedor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.estado = 'ativo' then
    insert into public.vendedores (tenant_id, loja_id, nome, usuario_id)
    values (new.tenant_id, new.loja_id, coalesce(nullif(trim(new.nome), ''), split_part(new.email, '@', 1)), new.usuario_id)
    on conflict (loja_id, usuario_id) where usuario_id is not null do update set ativo = true;
  else
    update public.vendedores set ativo = false where loja_id = new.loja_id and usuario_id = new.usuario_id;
  end if;
  return null;
end;
$$;
create trigger usuarios_loja_vendedor after insert or update of estado on public.usuarios_loja
  for each row execute function plataforma.membro_vendedor();

-- ---------------------------------------------------------------------------
-- Venda (M4) passa a gravar o vendedor do cadastro e o percentual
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

  return jsonb_build_object('id', v_id, 'numero', v_numero, 'total', v_total, 'troco', v_troco, 'avisos', v_avisos);
end;
$$;

-- ---------------------------------------------------------------------------
-- Vendedores e configuração
-- ---------------------------------------------------------------------------

-- p: {id?, nome, percentual (vazio = padrão da loja), ativo}. Só o dono.
create or replace function public.salvar_vendedor(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_nome text := trim(coalesce(p ->> 'nome', ''));
  v_pct numeric := plataforma.ler_numero(p ->> 'percentual');
  v_ativo boolean := coalesce((p ->> 'ativo')::boolean, true);
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono cadastra vendedores e percentuais.');
  if length(v_nome) not between 2 and 80 then
    raise exception 'Informe o nome do vendedor.' using errcode = 'P0001', hint = 'nome_invalido';
  end if;
  if nullif(trim(coalesce(p ->> 'percentual', '')), '') is not null and (v_pct is null or v_pct < 0 or v_pct > 100) then
    raise exception 'O percentual vai de 0 a 100.' using errcode = 'P0001', hint = 'percentual_invalido';
  end if;
  if v_id is null then
    insert into public.vendedores (tenant_id, loja_id, nome, percentual, ativo)
    values (plataforma.tenant_atual(), plataforma.loja_atual(), v_nome, round(v_pct, 2), v_ativo)
    returning id into v_id;
  else
    update public.vendedores set nome = v_nome, percentual = round(v_pct, 2), ativo = v_ativo
    where id = v_id and loja_id = plataforma.loja_atual();
    if not found then
      raise exception 'Vendedor não encontrado.' using errcode = 'P0001', hint = 'vendedor_invalido';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.definir_comissao_padrao(p_percentual numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono'], 'Só o dono define o percentual padrão.');
  if p_percentual is null or p_percentual < 0 or p_percentual > 100 then
    raise exception 'O percentual vai de 0 a 100.' using errcode = 'P0001', hint = 'percentual_invalido';
  end if;
  update public.lojas set comissao_padrao = round(p_percentual, 2) where id = plataforma.loja_atual();
end;
$$;

-- ---------------------------------------------------------------------------
-- Comissão do mês
-- ---------------------------------------------------------------------------

-- Início e fim do mês no fuso da loja.
create or replace function plataforma.limites_mes(p_mes date, out inicio timestamptz, out fim timestamptz)
language sql
immutable
set search_path = ''
as $$
  select
    (date_trunc('month', p_mes)::timestamp at time zone 'America/Sao_Paulo'),
    ((date_trunc('month', p_mes) + interval '1 month')::timestamp at time zone 'America/Sao_Paulo')
$$;
revoke all on function plataforma.limites_mes(date) from public, anon, authenticated;

-- Números do mês por vendedor, calculados das vendas.
create or replace function plataforma.calcular_comissoes(p_loja uuid, p_mes date)
returns table (vendedor_id uuid, vendas int, bruto numeric, descontos numeric, base numeric, comissao numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select v.vendedor_id, count(*)::int, sum(v.subtotal), sum(v.desconto_itens + v.desconto_venda), sum(v.total),
    sum(round(v.total * v.comissao_percentual / 100, 2))
  from public.vendas v, plataforma.limites_mes(p_mes) l
  where v.loja_id = p_loja and v.estado = 'concluida' and v.vendedor_id is not null
    and v.criada_em >= l.inicio and v.criada_em < l.fim
  group by v.vendedor_id
$$;
revoke all on function plataforma.calcular_comissoes(uuid, date) from public, anon, authenticated;

-- Resumo para a tela. Mês fechado devolve os números congelados.
-- O caixa recebe só a própria linha.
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
    coalesce(cv.base, c.base, 0), coalesce(cv.devolucoes, 0), coalesce(cv.comissao, c.comissao, 0),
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

-- Vendas de um vendedor no mês, com a comissão de cada uma.
create or replace function public.vendas_do_vendedor(p_vendedor uuid, p_mes date)
returns table (venda_id uuid, numero int, criada_em timestamptz, total numeric, percentual numeric, comissao numeric, estado text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver comissões.');
  if plataforma.papel_atual() = 'caixa' and not exists (
    select 1 from public.vendedores vd where vd.id = p_vendedor and vd.usuario_id = auth.uid()
  ) then
    raise exception 'Você só vê as próprias vendas.' using errcode = '42501', hint = 'sem_permissao';
  end if;
  return query
  select v.id, v.numero, v.criada_em, v.total, v.comissao_percentual,
    case when v.estado = 'concluida' then round(v.total * v.comissao_percentual / 100, 2) else 0 end, v.estado
  from public.vendas v, plataforma.limites_mes(p_mes) l
  where v.loja_id = plataforma.loja_atual() and v.vendedor_id = p_vendedor
    and v.criada_em >= l.inicio and v.criada_em < l.fim
  order by v.criada_em desc;
end;
$$;

-- Troca o vendedor de uma venda, com motivo, enquanto o mês estiver aberto.
create or replace function public.trocar_vendedor(p_venda uuid, p_vendedor uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venda public.vendas;
  v_novo public.vendedores;
  v_padrao numeric;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente trocam o vendedor.');
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo da troca.' using errcode = 'P0001', hint = 'motivo_obrigatorio';
  end if;
  select * into v_venda from public.vendas v where v.id = p_venda and v.loja_id = plataforma.loja_atual() for update;
  if v_venda.id is null or v_venda.estado <> 'concluida' then
    raise exception 'Venda não encontrada ou cancelada.' using errcode = 'P0001', hint = 'venda_invalida';
  end if;
  if exists (
    select 1 from public.comissoes_fechamentos f
    where f.loja_id = v_venda.loja_id
      and f.mes = date_trunc('month', v_venda.criada_em at time zone 'America/Sao_Paulo')::date
  ) then
    raise exception 'As comissões deste mês já foram fechadas.' using errcode = 'P0001', hint = 'mes_fechado';
  end if;
  select * into v_novo from public.vendedores vd where vd.id = p_vendedor and vd.loja_id = v_venda.loja_id and vd.ativo;
  if v_novo.id is null then
    raise exception 'Escolha um vendedor ativo.' using errcode = 'P0001', hint = 'vendedor_invalido';
  end if;
  if v_novo.id = v_venda.vendedor_id then
    raise exception 'A venda já é deste vendedor.' using errcode = 'P0001', hint = 'mesmo_vendedor';
  end if;
  select lj.comissao_padrao into v_padrao from public.lojas lj where lj.id = v_venda.loja_id;
  insert into public.vendas_vendedor_historico (tenant_id, loja_id, venda_id, vendedor_anterior, vendedor_novo, motivo, quem)
  values (v_venda.tenant_id, v_venda.loja_id, p_venda, v_venda.vendedor_id, v_novo.id, left(trim(p_motivo), 300), auth.uid());
  update public.vendas set vendedor_id = v_novo.id, vendedor_usuario_id = v_novo.usuario_id,
    comissao_percentual = coalesce(v_novo.percentual, v_padrao)
  where id = p_venda;
end;
$$;

-- Fecha o mês: congela os números por vendedor. Só o dono, e só mês atual ou anterior.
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
  insert into public.comissoes_vendedores (fechamento_id, vendedor_id, tenant_id, loja_id, vendas, bruto, descontos, base, comissao)
  select v_id, c.vendedor_id, plataforma.tenant_atual(), v_loja, c.vendas, c.bruto, c.descontos, c.base, c.comissao
  from plataforma.calcular_comissoes(v_loja, v_mes) c;
  return v_id;
end;
$$;

-- Registra o pagamento da comissão de um vendedor num mês fechado. Entra no DRE (M7) na data do pagamento.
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
  if not exists (select 1 from public.formas_pagamento f where f.id = p_forma and f.loja_id = plataforma.loja_atual() and f.tipo <> 'fiado') then
    raise exception 'Escolha como foi pago.' using errcode = 'P0001', hint = 'forma_invalida';
  end if;
  update public.comissoes_vendedores set pago_em = p_data, pago_por = auth.uid(), forma_id = p_forma
  where fechamento_id = v_fechamento and vendedor_id = p_vendedor and pago_em is null and comissao > 0;
  if not found then
    raise exception 'Nada a pagar para este vendedor no mês, ou já foi pago.' using errcode = 'P0001', hint = 'nada_a_pagar';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Execução
-- ---------------------------------------------------------------------------

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.salvar_vendedor(jsonb)',
    'public.definir_comissao_padrao(numeric)',
    'public.resumo_comissoes(date)',
    'public.vendas_do_vendedor(uuid, date)',
    'public.trocar_vendedor(uuid, uuid, text)',
    'public.fechar_comissoes(date)',
    'public.pagar_comissao(date, uuid, uuid, date)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
