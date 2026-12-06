-- M19 fase A: conexão com a Aura IA (docs/modulos/m19-aura-whatsapp.md).
-- Número de WhatsApp da loja, consentimento do cliente, recibo automático pela Aura e avisos da Aura.
-- Como no M5: o app só lê; a escrita é por função do banco. Os avisos da Aura chegam pelo servidor,
-- com a chave secreta, depois de conferida a assinatura.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

-- WhatsApp da loja na Aura. Uma linha por loja (a loja é a empresa na Aura).
create table public.whatsapp_lojas (
  loja_id uuid primary key references public.lojas (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  situacao text not null default 'desligado' check (situacao in ('desligado', 'conectando', 'conectado', 'problema')),
  numero text check (length(numero) <= 40),
  recibo_automatico boolean not null default false,
  conectado_em timestamptz,
  conectado_por uuid references auth.users (id) on delete set null,
  atualizado_em timestamptz not null default now()
);
create index whatsapp_lojas_tenant on public.whatsapp_lojas (tenant_id);
create index whatsapp_lojas_conectado_por on public.whatsapp_lojas (conectado_por);

alter table public.whatsapp_lojas enable row level security;
create policy "whatsapp_lojas: dono e gerente leem" on public.whatsapp_lojas
  for select to authenticated
  using (
    tenant_id = (select plataforma.tenant_atual())
    and loja_id = (select plataforma.loja_atual())
    and (select plataforma.papel_atual()) in ('dono', 'gerente')
  );
revoke all on public.whatsapp_lojas from anon, authenticated;
grant select on public.whatsapp_lojas to authenticated;

-- Consentimento de WhatsApp, separado do e-mail.
alter table public.clientes
  add column aceita_whatsapp boolean not null default false,
  add column aceita_whatsapp_em timestamptz,
  add column whatsapp_recusado_em timestamptz;

-- Envios pelo WhatsApp: além do botão manual (M5), os automáticos pela Aura.
alter table public.envios_whatsapp
  add column origem text not null default 'manual' check (origem in ('manual', 'aura')),
  add column situacao text check (situacao in ('pedido', 'enviado', 'entregue', 'lido', 'falhou')),
  add column cliente_id uuid references public.clientes (id) on delete set null,
  add column aura_mensagem_id text,
  add column erro text check (length(erro) <= 300),
  add column atualizado_em timestamptz;
alter table public.envios_whatsapp
  add constraint envios_whatsapp_situacao_da_aura check ((origem = 'aura') = (situacao is not null));
-- O recibo automático sai uma vez por venda.
create unique index envios_whatsapp_aura_venda on public.envios_whatsapp (venda_id) where origem = 'aura' and tipo = 'venda';
create index envios_whatsapp_aura_mensagem on public.envios_whatsapp (aura_mensagem_id) where aura_mensagem_id is not null;
create index envios_whatsapp_cliente on public.envios_whatsapp (cliente_id);

-- Avisos da Aura já processados, para não processar duas vezes. Só o servidor lê e grava.
create table public.aura_eventos (
  id text primary key check (length(id) <= 100),
  tipo text not null,
  recebido_em timestamptz not null default now()
);
create index aura_eventos_recebido on public.aura_eventos (recebido_em);
alter table public.aura_eventos enable row level security;
revoke all on public.aura_eventos from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------------

-- Telefone que vem da Aura (com 55 ou não) no formato dos clientes: DDD + número.
create or replace function plataforma.telefone_local(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when d ~ '^55[0-9]{10,11}$' then substr(d, 3)
    when d ~ '^[0-9]{10,11}$' then d
  end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x
$$;
revoke all on function plataforma.telefone_local(text) from public, anon, authenticated;

-- Grava o consentimento de WhatsApp com data. Sem telefone, não há consentimento.
create or replace function plataforma.gravar_whatsapp_cliente(p_cliente uuid, p_aceita boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.clientes
  set aceita_whatsapp = p_aceita and telefone is not null,
      aceita_whatsapp_em = case
        when p_aceita and telefone is not null and not aceita_whatsapp then now()
        when p_aceita and telefone is not null then aceita_whatsapp_em
      end,
      whatsapp_recusado_em = case
        when p_aceita and telefone is not null then null
        when aceita_whatsapp then now()
        else whatsapp_recusado_em
      end
  where id = p_cliente
$$;
revoke all on function plataforma.gravar_whatsapp_cliente(uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------

-- p: {id?, nome, telefone, email, cpf, aceita_email, aceita_whatsapp?}. Qualquer papel.
-- Sem a chave aceita_whatsapp, o consentimento de WhatsApp fica como está.
create or replace function public.salvar_cliente(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_nome text := trim(coalesce(p ->> 'nome', ''));
  v_telefone text := nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), '');
  v_email text := nullif(lower(trim(coalesce(p ->> 'email', ''))), '');
  v_cpf text := nullif(regexp_replace(coalesce(p ->> 'cpf', ''), '\D', '', 'g'), '');
  v_outro uuid;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para cadastrar cliente.');
  if length(v_nome) not between 2 and 120 then
    raise exception 'Informe o nome do cliente.' using errcode = 'P0001', hint = 'nome_invalido';
  end if;
  if v_telefone is not null and v_telefone !~ '^[0-9]{10,11}$' then
    raise exception 'Telefone com DDD, 10 ou 11 números.' using errcode = 'P0001', hint = 'telefone_invalido';
  end if;
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'E-mail inválido.' using errcode = 'P0001', hint = 'email_invalido';
  end if;
  if v_cpf is not null and v_cpf !~ '^[0-9]{11}$' then
    raise exception 'CPF com 11 números.' using errcode = 'P0001', hint = 'cpf_invalido';
  end if;
  select c.id into v_outro from public.clientes c
  where c.tenant_id = plataforma.tenant_atual() and c.telefone = v_telefone and c.id is distinct from v_id;
  if v_outro is not null then
    raise exception 'Já existe um cliente com este telefone.' using errcode = 'P0001', hint = 'telefone_duplicado', detail = v_outro::text;
  end if;
  select c.id into v_outro from public.clientes c
  where c.tenant_id = plataforma.tenant_atual() and c.cpf = v_cpf and c.id is distinct from v_id;
  if v_outro is not null then
    raise exception 'Já existe um cliente com este CPF.' using errcode = 'P0001', hint = 'cpf_duplicado', detail = v_outro::text;
  end if;

  if v_id is null then
    insert into public.clientes (tenant_id, loja_id, nome, telefone, email, cpf, aceita_email, criado_por)
    values (plataforma.tenant_atual(), plataforma.loja_atual(), v_nome, v_telefone, v_email, v_cpf,
      coalesce((p ->> 'aceita_email')::boolean, false) and v_email is not null, auth.uid())
    returning id into v_id;
  else
    update public.clientes set nome = v_nome, telefone = v_telefone, email = v_email, cpf = v_cpf,
      aceita_email = coalesce((p ->> 'aceita_email')::boolean, false) and v_email is not null
    where id = v_id and tenant_id = plataforma.tenant_atual();
    if not found then
      raise exception 'Cliente não encontrado.' using errcode = 'P0001', hint = 'cliente_invalido';
    end if;
  end if;

  if p ? 'aceita_whatsapp' then
    perform plataforma.gravar_whatsapp_cliente(v_id, coalesce((p ->> 'aceita_whatsapp')::boolean, false));
  elsif v_telefone is null then
    -- Telefone apagado: o consentimento cai junto.
    perform plataforma.gravar_whatsapp_cliente(v_id, false);
  end if;
  return v_id;
end;
$$;

-- Consentimento marcado na hora de receber, no PDV. Qualquer papel.
create or replace function public.definir_whatsapp_cliente(p_cliente uuid, p_aceita boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para alterar o cliente.');
  if not exists (select 1 from public.clientes c where c.id = p_cliente and c.tenant_id = plataforma.tenant_atual()) then
    raise exception 'Cliente não encontrado.' using errcode = 'P0001', hint = 'cliente_invalido';
  end if;
  perform plataforma.gravar_whatsapp_cliente(p_cliente, coalesce(p_aceita, false));
end;
$$;

-- Busca de clientes devolve também o consentimento de WhatsApp.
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
  credito numeric,
  aceita_whatsapp boolean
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
    coalesce((select sum(cc.valor) from public.creditos_clientes cc where cc.cliente_id = c.id), 0),
    c.aceita_whatsapp
  from public.clientes c, t
  where t.texto is null
    or c.busca like '%' || t.texto || '%'
    or (t.digitos is not null and length(t.digitos) >= 4 and (c.telefone like '%' || t.digitos || '%' or c.cpf = t.digitos))
  order by c.nome
  limit least(greatest(coalesce(p_limite, 10), 1), 100)
$$;

-- ---------------------------------------------------------------------------
-- Canal da loja
-- ---------------------------------------------------------------------------

-- Guarda a situação do número, lida na Aura pelo servidor. Dono e gerente (a tela sincroniza ao abrir).
-- "conectando" é só do dono, que é quem conecta.
create or replace function public.salvar_canal_whatsapp(p_situacao text, p_numero text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente veem o WhatsApp da loja.');
  if p_situacao is null or p_situacao not in ('desligado', 'conectando', 'conectado', 'problema') then
    raise exception 'Situação inválida.' using errcode = 'P0001', hint = 'situacao_invalida';
  end if;
  if p_situacao = 'conectando' and plataforma.papel_atual() <> 'dono' then
    raise exception 'Só o dono conecta o WhatsApp da loja.' using errcode = 'P0001', hint = 'sem_permissao';
  end if;
  insert into public.whatsapp_lojas as w (loja_id, tenant_id, situacao, numero, conectado_em, conectado_por, atualizado_em)
  values (
    plataforma.loja_atual(), plataforma.tenant_atual(), p_situacao, left(nullif(trim(p_numero), ''), 40),
    case when p_situacao = 'conectado' then now() end,
    case when p_situacao = 'conectado' then auth.uid() end,
    now()
  )
  on conflict (loja_id) do update set
    situacao = excluded.situacao,
    numero = coalesce(excluded.numero, case when excluded.situacao = 'conectado' then w.numero end),
    conectado_em = case when excluded.situacao <> 'conectado' then w.conectado_em when w.situacao = 'conectado' then w.conectado_em else now() end,
    conectado_por = case when excluded.situacao = 'conectado' and w.situacao <> 'conectado' then auth.uid() else w.conectado_por end,
    atualizado_em = now();
end;
$$;

-- Liga ou desliga o recibo automático. Só com o número conectado. Dono e gerente.
create or replace function public.definir_recibo_automatico(p_ligado boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'Só dono e gerente mudam o recibo automático.');
  if coalesce(p_ligado, false) and not exists (
    select 1 from public.whatsapp_lojas w where w.loja_id = plataforma.loja_atual() and w.situacao = 'conectado'
  ) then
    raise exception 'Conecte o WhatsApp da loja antes.' using errcode = 'P0001', hint = 'nao_conectado';
  end if;
  update public.whatsapp_lojas set recibo_automatico = coalesce(p_ligado, false), atualizado_em = now()
  where loja_id = plataforma.loja_atual();
end;
$$;

-- ---------------------------------------------------------------------------
-- Recibo automático
-- ---------------------------------------------------------------------------

-- Confere se o recibo pode sair pela Aura e reserva o registro antes de chamar a Aura.
-- Devolve {enviar: true, id, telefone, cliente, loja} ou {enviar: false, situacao[, telefone]}.
-- Situações: nao_conectado, desligado, sem_telefone, sem_consentimento, ja_enviado.
create or replace function public.preparar_whatsapp(p_venda uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vendas;
  c public.clientes;
  w public.whatsapp_lojas;
  e public.envios_whatsapp;
  v_id bigint;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para enviar o recibo.');
  v := plataforma.venda_do_recibo(p_venda);
  if v.estado = 'cancelada' then
    raise exception 'Venda cancelada não gera recibo.' using errcode = 'P0001', hint = 'venda_cancelada';
  end if;

  select * into w from public.whatsapp_lojas where loja_id = v.loja_id;
  if w.loja_id is null or w.situacao <> 'conectado' then
    return jsonb_build_object('enviar', false, 'situacao', 'nao_conectado');
  end if;
  if not w.recibo_automatico then
    return jsonb_build_object('enviar', false, 'situacao', 'desligado');
  end if;
  select * into c from public.clientes where id = v.cliente_id;
  if c.id is null or c.telefone is null then
    return jsonb_build_object('enviar', false, 'situacao', 'sem_telefone');
  end if;
  if not c.aceita_whatsapp then
    return jsonb_build_object('enviar', false, 'situacao', 'sem_consentimento');
  end if;

  -- Uma vez por venda. Falha, ou pedido parado há mais de 5 minutos, pode tentar de novo.
  select * into e from public.envios_whatsapp
  where venda_id = v.id and origem = 'aura' and tipo = 'venda'
  for update;
  if e.id is not null then
    if e.situacao <> 'falhou' and not (e.situacao = 'pedido' and e.atualizado_em < now() - interval '5 minutes') then
      return jsonb_build_object('enviar', false, 'situacao', 'ja_enviado', 'telefone', c.telefone);
    end if;
    update public.envios_whatsapp
    set situacao = 'pedido', erro = null, aura_mensagem_id = null, quem = auth.uid(), quando = now(), atualizado_em = now(), cliente_id = c.id
    where id = e.id;
    v_id := e.id;
  else
    insert into public.envios_whatsapp (tenant_id, loja_id, tipo, venda_id, quem, origem, situacao, cliente_id, atualizado_em)
    values (v.tenant_id, v.loja_id, 'venda', v.id, auth.uid(), 'aura', 'pedido', c.id, now())
    on conflict do nothing
    returning id into v_id;
    if v_id is null then
      return jsonb_build_object('enviar', false, 'situacao', 'ja_enviado', 'telefone', c.telefone);
    end if;
  end if;

  return jsonb_build_object(
    'enviar', true,
    'id', v_id,
    'telefone', c.telefone,
    'cliente', jsonb_build_object('id', c.id, 'nome', c.nome),
    'loja', (select coalesce(nullif(trim(l.remetente_nome), ''), l.nome) from public.lojas l where l.id = v.loja_id)
  );
end;
$$;

-- Resultado do pedido à Aura: com id da mensagem, "enviado"; sem id, "falhou" com o motivo.
create or replace function public.concluir_whatsapp(p_id bigint, p_mensagem_id text, p_erro text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para enviar o recibo.');
  update public.envios_whatsapp
  set situacao = case when nullif(p_mensagem_id, '') is not null then 'enviado' else 'falhou' end,
      aura_mensagem_id = left(nullif(p_mensagem_id, ''), 100),
      erro = case when nullif(p_mensagem_id, '') is null then left(coalesce(nullif(p_erro, ''), 'Falha no envio.'), 300) end,
      atualizado_em = now()
  where id = p_id and quem = auth.uid() and origem = 'aura' and situacao = 'pedido' and loja_id = plataforma.loja_atual();
end;
$$;

-- ---------------------------------------------------------------------------
-- Avisos da Aura (só o servidor, com a chave secreta)
-- ---------------------------------------------------------------------------

-- p: o aviso inteiro {id, type, created_at, data}. A loja vem de data.workspace.external_id.
-- Devolve {repetido} para aviso já visto, ou {ok} com, para contato novo, o cliente a ligar na Aura.
create or replace function public.webhook_aura(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_evento text := left(p ->> 'id', 100);
  v_tipo text := p ->> 'type';
  d jsonb := coalesce(p -> 'data', '{}'::jsonb);
  v_loja uuid;
  v_tenant uuid;
  v_novo text;
  v_telefone text;
  v_texto text;
  c public.clientes;
begin
  if v_evento is null or v_tipo is null then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.aura_eventos (id, tipo) values (v_evento, left(v_tipo, 60)) on conflict do nothing;
  if not found then
    return jsonb_build_object('repetido', true);
  end if;
  delete from public.aura_eventos where recebido_em < now() - interval '30 days';

  begin
    v_loja := (d #>> '{workspace,external_id}')::uuid;
  exception when invalid_text_representation then
    v_loja := null;
  end;
  select l.tenant_id into v_tenant from public.lojas l where l.id = v_loja;
  if v_tenant is null then
    return jsonb_build_object('ok', true);
  end if;

  if v_tipo = 'message.status' then
    v_novo := case d #>> '{message,status}'
      when 'sent' then 'enviado' when 'delivered' then 'entregue' when 'read' then 'lido' when 'failed' then 'falhou' end;
    if v_novo is not null then
      -- Fora de ordem não rebaixa; falha vale a qualquer momento.
      update public.envios_whatsapp
      set situacao = v_novo,
          erro = case when v_novo = 'falhou' then 'O WhatsApp não entregou a mensagem.' else erro end,
          atualizado_em = now()
      where loja_id = v_loja and origem = 'aura' and aura_mensagem_id = d #>> '{message,id}'
        and situacao <> 'falhou'
        and (v_novo = 'falhou'
          or array_position(array['pedido', 'enviado', 'entregue', 'lido'], situacao) < array_position(array['pedido', 'enviado', 'entregue', 'lido'], v_novo));
    end if;
    return jsonb_build_object('ok', true);
  end if;

  v_telefone := plataforma.telefone_local(d #>> '{contact,phone}');
  if v_telefone is null then
    return jsonb_build_object('ok', true);
  end if;
  select * into c from public.clientes where tenant_id = v_tenant and telefone = v_telefone;

  if v_tipo = 'contact.created' then
    if c.id is null or d #>> '{contact,id}' is null then
      return jsonb_build_object('ok', true);
    end if;
    return jsonb_build_object('ok', true, 'ligar', jsonb_build_object('contato', d #>> '{contact,id}', 'cliente', c.id, 'nome', c.nome));
  end if;

  if v_tipo = 'message.received' and c.id is not null then
    v_texto := upper(plataforma.sem_acento(trim(coalesce(d #>> '{message,body}', ''))));
    if v_texto in ('SAIR', 'PARAR', 'CANCELAR', 'STOP') and c.aceita_whatsapp then
      perform plataforma.gravar_whatsapp_cliente(c.id, false);
    end if;
  end if;
  return jsonb_build_object('ok', true);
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
    'public.salvar_cliente(jsonb)',
    'public.definir_whatsapp_cliente(uuid, boolean)',
    'public.buscar_clientes(text, int)',
    'public.salvar_canal_whatsapp(text, text)',
    'public.definir_recibo_automatico(boolean)',
    'public.preparar_whatsapp(uuid)',
    'public.concluir_whatsapp(bigint, text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

revoke all on function public.webhook_aura(jsonb) from public, anon, authenticated;
grant execute on function public.webhook_aura(jsonb) to service_role;
