-- M5 Recibos: recibo digital por link, registro de e-mails e de WhatsApp, descadastro e limite mensal.
-- Especificação: docs/modulos/m5-recibos.md.
--
-- O envio em si (Resend) acontece no servidor do app. O banco guarda o link, confere
-- consentimento e limite antes do envio, registra o resultado e recebe os webhooks.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

-- Quando o cliente deixou de aceitar e-mail (descadastro, bounce ou spam).
alter table public.clientes add column email_recusado_em timestamptz;

-- Limite mensal de e-mails por tenant, definido pela Kynovia. Sem linha, vale 2.000.
create table plataforma.limites_email (
  tenant_id uuid primary key references plataforma.tenants (id) on delete cascade,
  limite_mensal int not null check (limite_mensal >= 0),
  atualizado_em timestamptz not null default now()
);
revoke all on plataforma.limites_email from public, anon, authenticated;

-- Link público do recibo. O código tem 32 caracteres hexadecimais (122 bits aleatórios).
create table public.recibos_links (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  tipo text not null check (tipo in ('venda', 'troca', 'devolucao')),
  venda_id uuid not null references public.vendas (id) on delete cascade,
  devolucao_id uuid references public.devolucoes (id) on delete cascade,
  codigo text not null unique check (codigo ~ '^[0-9a-f]{32}$'),
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '1 year',
  constraint recibo_devolucao check ((tipo = 'devolucao') = (devolucao_id is not null))
);
create index recibos_links_venda on public.recibos_links (venda_id, tipo);
create index recibos_links_devolucao on public.recibos_links (devolucao_id);
create index recibos_links_tenant on public.recibos_links (tenant_id);
create index recibos_links_loja on public.recibos_links (loja_id);
create index recibos_links_criado_por on public.recibos_links (criado_por);

-- Cada e-mail que sai (ou deixa de sair) pela Resend.
create table public.envios_email (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  tipo text not null check (tipo in ('recibo', 'troca', 'devolucao', 'convite')),
  venda_id uuid references public.vendas (id) on delete cascade,
  devolucao_id uuid references public.devolucoes (id) on delete cascade,
  cliente_id uuid references public.clientes (id) on delete set null,
  destinatario text not null check (destinatario = lower(destinatario) and destinatario ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  automatico boolean not null default false,
  estado text not null default 'enviando'
    check (estado in ('enviando', 'enviado', 'atrasado', 'entregue', 'nao_enviado', 'devolvido', 'spam')),
  resend_id text unique,
  erro text check (length(erro) <= 300),
  pedido_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index envios_email_tenant_mes on public.envios_email (tenant_id, criado_em);
create index envios_email_venda on public.envios_email (venda_id);
create index envios_email_devolucao on public.envios_email (devolucao_id);
create index envios_email_cliente on public.envios_email (cliente_id);
create index envios_email_loja on public.envios_email (loja_id);
create index envios_email_pedido_por on public.envios_email (pedido_por);

-- Uso do botão de WhatsApp. O sistema não sabe se a mensagem saiu; o número digitado não é gravado.
create table public.envios_whatsapp (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  tipo text not null check (tipo in ('venda', 'troca', 'devolucao')),
  venda_id uuid not null references public.vendas (id) on delete cascade,
  devolucao_id uuid references public.devolucoes (id) on delete cascade,
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index envios_whatsapp_venda on public.envios_whatsapp (venda_id);
create index envios_whatsapp_devolucao on public.envios_whatsapp (devolucao_id);
create index envios_whatsapp_tenant on public.envios_whatsapp (tenant_id);
create index envios_whatsapp_loja on public.envios_whatsapp (loja_id);
create index envios_whatsapp_quem on public.envios_whatsapp (quem);

revoke all on public.recibos_links, public.envios_email, public.envios_whatsapp from anon, authenticated;
grant select on public.recibos_links, public.envios_email, public.envios_whatsapp to authenticated;

alter table public.recibos_links enable row level security;
alter table public.envios_email enable row level security;
alter table public.envios_whatsapp enable row level security;

create policy "recibos_links: membro lê" on public.recibos_links
  for select to authenticated using (loja_id = (select plataforma.loja_atual()));
create policy "envios_email: dono e gerente leem" on public.envios_email
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));
create policy "envios_whatsapp: dono e gerente leem" on public.envios_whatsapp
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and (select plataforma.papel_atual()) in ('dono', 'gerente'));

-- ---------------------------------------------------------------------------
-- Auxiliares internos
-- ---------------------------------------------------------------------------

-- Venda que o usuário pode usar para recibo. Dono e gerente: qualquer venda da loja.
-- Caixa: venda do caixa aberto, ou a venda de uma devolução que ele mesmo registrou no caixa aberto.
create or replace function plataforma.venda_do_recibo(p_venda uuid, p_devolucao uuid default null)
returns public.vendas
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.vendas;
begin
  select * into v from public.vendas where id = p_venda and loja_id = plataforma.loja_atual();
  if not found or (
    plataforma.papel_atual() = 'caixa'
    and not exists (select 1 from public.caixas c where c.id = v.caixa_id and c.estado = 'aberto')
    and not exists (
      select 1 from public.devolucoes d join public.caixas c on c.id = d.caixa_id
      where d.id = p_devolucao and d.venda_id = p_venda and d.registrada_por = auth.uid() and c.estado = 'aberto'
    )
  ) then
    raise exception 'Venda não encontrada.' using hint = 'venda_nao_encontrada';
  end if;
  return v;
end;
$$;
revoke all on function plataforma.venda_do_recibo(uuid, uuid) from public, anon, authenticated;

create or replace function plataforma.limite_email(p_tenant uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select l.limite_mensal from plataforma.limites_email l where l.tenant_id = p_tenant), 2000)
$$;
revoke all on function plataforma.limite_email(uuid) from public, anon, authenticated;

-- E-mails que contam no limite do mês corrente (horário de São Paulo). Falhas não contam.
create or replace function plataforma.emails_do_mes(p_tenant uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.envios_email e
  where e.tenant_id = p_tenant and e.estado <> 'nao_enviado'
    and e.criado_em >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')
$$;
revoke all on function plataforma.emails_do_mes(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Link do recibo
-- ---------------------------------------------------------------------------

-- Devolve o código do link do recibo, criando um novo se não houver válido.
create or replace function public.link_recibo(p_tipo text, p_venda uuid, p_devolucao uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vendas;
  v_dev uuid := case when p_tipo = 'devolucao' then p_devolucao end;
  v_codigo text;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para enviar o recibo.');
  if p_tipo is null or p_tipo not in ('venda', 'troca', 'devolucao') then
    raise exception 'Tipo de recibo inválido.' using hint = 'tipo_invalido';
  end if;
  v := plataforma.venda_do_recibo(p_venda, v_dev);
  if p_tipo = 'devolucao' and not exists (select 1 from public.devolucoes d where d.id = v_dev and d.venda_id = v.id) then
    raise exception 'Devolução não encontrada.' using hint = 'devolucao_nao_encontrada';
  end if;
  if p_tipo = 'troca' and not exists (select 1 from public.vendas_itens i where i.venda_id = v.id and i.presente) then
    raise exception 'Esta venda não tem item para presente.' using hint = 'sem_presente';
  end if;

  -- Um link válido por venda, tipo e devolução. Pedidos simultâneos esperam a vez.
  perform pg_advisory_xact_lock(hashtextextended('recibo:' || v.id::text, 0));
  select l.codigo into v_codigo from public.recibos_links l
  where l.venda_id = v.id and l.tipo = p_tipo and l.devolucao_id is not distinct from v_dev and l.expira_em > now() + interval '1 day'
  order by l.expira_em desc
  limit 1;
  if v_codigo is null then
    insert into public.recibos_links (tenant_id, loja_id, tipo, venda_id, devolucao_id, codigo, criado_por)
    values (v.tenant_id, v.loja_id, p_tipo, v.id, v_dev, replace(gen_random_uuid()::text, '-', ''), auth.uid())
    returning codigo into v_codigo;
  end if;
  return v_codigo;
end;
$$;

-- Dados do recibo para a página pública e para o e-mail. Sem CPF, telefone nem e-mail do cliente:
-- só o primeiro nome. Código inválido ou vencido devolve null.
create or replace function public.recibo_publico(p_codigo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  l public.recibos_links;
  v public.vendas;
  lj public.lojas;
  r jsonb;
  v_itens jsonb;
  v_devolucoes jsonb;
begin
  if p_codigo is null or p_codigo !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  select * into l from public.recibos_links where codigo = p_codigo and expira_em > now();
  if not found then
    return null;
  end if;
  select * into v from public.vendas where id = l.venda_id;
  select * into lj from public.lojas where id = l.loja_id;

  r := jsonb_build_object(
    'tipo', l.tipo,
    'loja', jsonb_build_object(
      'nome', lj.nome,
      'tipo_documento', lj.tipo_documento,
      'documento', lj.documento,
      'telefone', lj.telefone,
      'email', lj.email_resposta,
      'endereco', nullif(concat_ws(' · ',
        nullif(concat_ws(', ', lj.logradouro, lj.numero), ''),
        lj.bairro,
        nullif(concat_ws('/', lj.cidade, lj.uf), '')), ''),
      'prazo_troca', lj.prazo_troca
    ),
    'numero', v.numero,
    'criada_em', v.criada_em,
    'estado', v.estado,
    'cancelada_em', v.cancelada_em,
    'cliente', (select nullif(split_part(trim(c.nome), ' ', 1), '') from public.clientes c where c.id = v.cliente_id),
    'vendedor', (select vd.nome from public.vendedores vd where vd.id = v.vendedor_id),
    'pode_sair', exists (select 1 from public.clientes c where c.id = v.cliente_id and c.email is not null)
  );

  if l.tipo = 'troca' then
    -- Recibo de presente: só os itens marcados, sem valores.
    select coalesce(jsonb_agg(jsonb_build_object('descricao', i.descricao, 'quantidade', i.quantidade) order by i.id), '[]')
    into v_itens
    from public.vendas_itens i where i.venda_id = v.id and i.presente;
    return r || jsonb_build_object('itens', v_itens);
  end if;

  if l.tipo = 'devolucao' then
    return r || jsonb_build_object('devolucao', (
      select jsonb_build_object(
        'registrada_em', d.registrada_em,
        'valor_total', d.valor_total,
        'valor_fiado', d.valor_fiado,
        'valor_credito', d.valor_credito,
        'valor_reembolsado', d.valor_reembolsado,
        'forma_reembolso', (select f.nome from public.formas_pagamento f where f.id = d.forma_reembolso_id),
        'itens', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'descricao', i.descricao, 'quantidade', di.quantidade, 'estado', di.estado, 'valor', di.valor) order by di.id), '[]')
          from public.devolucoes_itens di join public.vendas_itens i on i.id = di.venda_item_id
          where di.devolucao_id = d.id)
      )
      from public.devolucoes d where d.id = l.devolucao_id
    ));
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'descricao', i.descricao, 'quantidade', i.quantidade, 'preco_unitario', i.preco_unitario,
    'desconto', i.desconto, 'total', i.total, 'presente', i.presente) order by i.id), '[]')
  into v_itens
  from public.vendas_itens i where i.venda_id = v.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'registrada_em', d.registrada_em,
    'valor_total', d.valor_total,
    'itens', (
      select coalesce(jsonb_agg(jsonb_build_object('descricao', i.descricao, 'quantidade', di.quantidade) order by di.id), '[]')
      from public.devolucoes_itens di join public.vendas_itens i on i.id = di.venda_item_id
      where di.devolucao_id = d.id)
  ) order by d.registrada_em), '[]')
  into v_devolucoes
  from public.devolucoes d where d.venda_id = v.id;

  return r || jsonb_build_object(
    'itens', v_itens,
    'subtotal', v.subtotal,
    'desconto', v.desconto_itens + v.desconto_venda,
    'total', v.total,
    'troco', v.troco,
    'pagamentos', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', f.nome, 'valor', p.valor, 'parcelas', p.parcelas) order by p.valor desc), '[]')
      from public.vendas_pagamentos p join public.formas_pagamento f on f.id = p.forma_id
      where p.venda_id = v.id),
    'devolucoes', v_devolucoes
  );
end;
$$;

-- Descadastro pelo link do recibo: o cliente da venda deixa de receber e-mails da loja.
create or replace function public.descadastrar_email(p_codigo text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente uuid;
begin
  if p_codigo is null or p_codigo !~ '^[0-9a-f]{32}$' then
    return false;
  end if;
  select v.cliente_id into v_cliente
  from public.recibos_links l join public.vendas v on v.id = l.venda_id
  where l.codigo = p_codigo and l.expira_em > now();
  if v_cliente is null then
    return false;
  end if;
  update public.clientes
  set aceita_email = false, email_recusado_em = coalesce(email_recusado_em, now())
  where id = v_cliente;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- E-mail
-- ---------------------------------------------------------------------------

-- Confere se o e-mail pode sair e reserva o registro antes de chamar a Resend.
-- p: tipo (recibo, troca, devolucao, convite), venda_id, devolucao_id, destinatario,
--    automatico (só recibo de venda, exige consentimento) e configurado (a chave existe no servidor).
-- Devolve {enviar: true, id, destinatario, loja} ou {enviar: false, situacao[, id]}.
create or replace function public.preparar_email(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text := p ->> 'tipo';
  v_auto boolean := coalesce((p ->> 'automatico')::boolean, false);
  v_config boolean := coalesce((p ->> 'configurado')::boolean, true);
  v_dev uuid;
  v public.vendas;
  c public.clientes;
  lj public.lojas;
  v_dest text;
  v_erro text;
  v_situacao text;
  v_id uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para enviar e-mail.');
  if v_tipo is null or v_tipo not in ('recibo', 'troca', 'devolucao', 'convite') then
    raise exception 'Tipo de e-mail inválido.' using hint = 'tipo_invalido';
  end if;
  if v_auto and v_tipo <> 'recibo' then
    raise exception 'Só o recibo de venda sai sozinho.' using hint = 'tipo_invalido';
  end if;

  if v_tipo <> 'convite' then
    v_dev := case when v_tipo = 'devolucao' then nullif(p ->> 'devolucao_id', '')::uuid end;
    v := plataforma.venda_do_recibo(nullif(p ->> 'venda_id', '')::uuid, v_dev);
    if v_tipo = 'devolucao' and not exists (select 1 from public.devolucoes d where d.id = v_dev and d.venda_id = v.id) then
      raise exception 'Devolução não encontrada.' using hint = 'devolucao_nao_encontrada';
    end if;
    if v.estado = 'cancelada' then
      raise exception 'Venda cancelada não gera e-mail.' using hint = 'venda_cancelada';
    end if;
    select * into c from public.clientes where id = v.cliente_id;
  end if;

  if v_auto then
    if c.id is null or c.email is null then
      return jsonb_build_object('enviar', false, 'situacao', 'sem_email');
    end if;
    if not v.aceita_email or not c.aceita_email then
      return jsonb_build_object('enviar', false, 'situacao', 'sem_consentimento');
    end if;
    -- O automático sai uma vez só por venda, mesmo que a tela peça de novo.
    select e.destinatario into v_dest from public.envios_email e
    where e.venda_id = v.id and e.tipo = 'recibo' and e.automatico and e.estado <> 'nao_enviado'
    limit 1;
    if v_dest is not null then
      return jsonb_build_object('enviar', false, 'situacao', 'ja_enviado', 'destinatario', v_dest);
    end if;
    v_dest := lower(c.email);
  else
    v_dest := coalesce(nullif(lower(trim(p ->> 'destinatario')), ''), lower(c.email));
  end if;
  if v_dest is null then
    return jsonb_build_object('enviar', false, 'situacao', 'sem_email');
  end if;
  if length(v_dest) > 254 or v_dest !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Confira o e-mail.' using hint = 'email_invalido';
  end if;

  if not v_config then
    v_erro := 'O e-mail da loja ainda não está ligado.';
    v_situacao := 'nao_configurado';
  elsif plataforma.emails_do_mes(plataforma.tenant_atual()) >= plataforma.limite_email(plataforma.tenant_atual()) then
    v_erro := 'Limite de e-mails do mês atingido.';
    v_situacao := 'limite';
  end if;

  insert into public.envios_email (
    tenant_id, loja_id, tipo, venda_id, devolucao_id, cliente_id, destinatario, automatico, estado, erro, pedido_por
  ) values (
    plataforma.tenant_atual(), plataforma.loja_atual(), v_tipo, v.id, v_dev, c.id, v_dest, v_auto,
    case when v_erro is null then 'enviando' else 'nao_enviado' end, v_erro, auth.uid()
  )
  returning id into v_id;

  if v_erro is not null then
    return jsonb_build_object('enviar', false, 'situacao', v_situacao, 'id', v_id);
  end if;

  select * into lj from public.lojas where id = plataforma.loja_atual();
  return jsonb_build_object(
    'enviar', true,
    'id', v_id,
    'destinatario', v_dest,
    'loja', jsonb_build_object('nome', coalesce(nullif(trim(lj.remetente_nome), ''), lj.nome), 'email_resposta', lj.email_resposta)
  );
end;
$$;

-- Resultado da chamada à Resend: com id, "enviado"; sem id, "não enviado" com o erro.
create or replace function public.concluir_email(p_id uuid, p_resend_id text, p_erro text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para enviar e-mail.');
  update public.envios_email
  set estado = case when nullif(p_resend_id, '') is not null then 'enviado' else 'nao_enviado' end,
      resend_id = nullif(p_resend_id, ''),
      erro = case when nullif(p_resend_id, '') is null then left(coalesce(nullif(p_erro, ''), 'Falha no envio.'), 300) end,
      atualizado_em = now()
  where id = p_id and pedido_por = auth.uid() and estado = 'enviando';
end;
$$;

-- Webhook da Resend (chamado pelo servidor com a chave secreta, depois de conferir a assinatura).
-- Eventos fora de ordem não rebaixam o estado. Bounce e spam desmarcam o consentimento do cliente.
create or replace function public.webhook_email(p_resend_id text, p_evento text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.envios_email;
  v_novo text := case p_evento
    when 'email.sent' then 'enviado'
    when 'email.delivery_delayed' then 'atrasado'
    when 'email.delivered' then 'entregue'
    when 'email.failed' then 'nao_enviado'
    when 'email.bounced' then 'devolvido'
    when 'email.complained' then 'spam'
  end;
  v_peso_novo int;
  v_peso_atual int;
begin
  if v_novo is null or p_resend_id is null then
    return false;
  end if;
  select * into e from public.envios_email where resend_id = p_resend_id for update;
  if not found then
    return false;
  end if;
  v_peso_novo := array_position(array['enviando', 'enviado', 'atrasado', 'entregue', 'nao_enviado', 'devolvido', 'spam'], v_novo);
  v_peso_atual := array_position(array['enviando', 'enviado', 'atrasado', 'entregue', 'nao_enviado', 'devolvido', 'spam'], e.estado);
  if v_peso_novo > v_peso_atual then
    update public.envios_email
    set estado = v_novo,
        erro = case when v_novo in ('nao_enviado', 'devolvido', 'spam') then
          case v_novo when 'devolvido' then 'O e-mail voltou (endereço inválido ou caixa cheia).'
                      when 'spam' then 'O cliente marcou como spam.'
                      else 'A Resend não conseguiu enviar.' end
          else erro end,
        atualizado_em = now()
    where id = e.id;
  end if;
  if v_novo in ('devolvido', 'spam') and e.cliente_id is not null then
    update public.clientes
    set aceita_email = false, email_recusado_em = coalesce(email_recusado_em, now())
    where id = e.cliente_id and lower(email) = e.destinatario;
  end if;
  return true;
end;
$$;

-- Uso de e-mail no mês, para o aviso do dono quando o limite é atingido.
create or replace function public.uso_email()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O uso de e-mail é de dono e gerente.');
  return jsonb_build_object(
    'usados', plataforma.emails_do_mes(plataforma.tenant_atual()),
    'limite', plataforma.limite_email(plataforma.tenant_atual())
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- WhatsApp
-- ---------------------------------------------------------------------------

create or replace function public.registrar_whatsapp(p_tipo text, p_venda uuid, p_devolucao uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vendas;
  v_dev uuid := case when p_tipo = 'devolucao' then p_devolucao end;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para enviar o recibo.');
  if p_tipo is null or p_tipo not in ('venda', 'troca', 'devolucao') then
    raise exception 'Tipo de recibo inválido.' using hint = 'tipo_invalido';
  end if;
  v := plataforma.venda_do_recibo(p_venda, v_dev);
  if p_tipo = 'devolucao' and not exists (select 1 from public.devolucoes d where d.id = v_dev and d.venda_id = v.id) then
    raise exception 'Devolução não encontrada.' using hint = 'devolucao_nao_encontrada';
  end if;
  insert into public.envios_whatsapp (tenant_id, loja_id, tipo, venda_id, devolucao_id, quem)
  values (v.tenant_id, v.loja_id, p_tipo, v.id, v_dev, auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.link_recibo(text, uuid, uuid)',
    'public.preparar_email(jsonb)',
    'public.concluir_email(uuid, text, text)',
    'public.uso_email()',
    'public.registrar_whatsapp(text, uuid, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- Abertas sem login: a página do recibo e o descadastro.
  foreach f in array array['public.recibo_publico(text)', 'public.descadastrar_email(text)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end;
$$;

-- Só o servidor, com a chave secreta, registra eventos da Resend.
revoke all on function public.webhook_email(text, text) from public, anon, authenticated;
grant execute on function public.webhook_email(text, text) to service_role;
