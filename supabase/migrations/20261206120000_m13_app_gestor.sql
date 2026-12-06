-- M13: app do gestor (Kynovia Loja Gestor), docs/modulos/m13-app-gestor.md.
-- App só de leitura para dono e gerente, com notificações no celular (Web Push).
-- As telas leem por funções que conferem o papel. As notificações saem do servidor com a chave secreta:
-- as funções de envio são só do service_role.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

-- Aparelhos inscritos para receber avisos, por pessoa e por loja.
create table public.gestor_inscricoes (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  aparelho text check (length(aparelho) <= 60),
  criada_em timestamptz not null default now(),
  ultimo_envio_em timestamptz
);
create index gestor_inscricoes_tenant on public.gestor_inscricoes (tenant_id);
create index gestor_inscricoes_loja_usuario on public.gestor_inscricoes (loja_id, usuario_id);
create index gestor_inscricoes_usuario on public.gestor_inscricoes (usuario_id);

-- Quais avisos cada pessoa quer, por loja. Sem linha: os padrões da especificação.
create table public.gestor_preferencias (
  loja_id uuid not null references public.lojas (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  venda boolean not null default true,
  cancelamento boolean not null default true,
  fechamento boolean not null default true,
  desconto boolean not null default false,
  resumo_dia boolean not null default false,
  esconder_valores boolean not null default false,
  atualizado_em timestamptz not null default now(),
  primary key (loja_id, usuario_id)
);
create index gestor_preferencias_tenant on public.gestor_preferencias (tenant_id);
create index gestor_preferencias_usuario on public.gestor_preferencias (usuario_id);

-- Avisos enviados, para a aba Avisos. Guardados por 30 dias.
create table public.gestor_avisos (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references plataforma.tenants (id) on delete cascade,
  loja_id uuid not null references public.lojas (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('venda', 'cancelamento', 'fechamento', 'desconto', 'resumo', 'teste')),
  ref uuid,
  texto text not null check (length(texto) <= 300),
  criado_em timestamptz not null default now()
);
create index gestor_avisos_usuario on public.gestor_avisos (loja_id, usuario_id, criado_em desc);
create index gestor_avisos_tenant on public.gestor_avisos (tenant_id);
create index gestor_avisos_usuario_id on public.gestor_avisos (usuario_id);
create index gestor_avisos_criado on public.gestor_avisos (criado_em);

alter table public.gestor_inscricoes enable row level security;
alter table public.gestor_preferencias enable row level security;
alter table public.gestor_avisos enable row level security;

-- Cada pessoa lê só o que é seu, na loja atual, sendo dono ou gerente.
create policy "gestor_inscricoes: cada um lê as suas" on public.gestor_inscricoes
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and usuario_id = (select auth.uid())
    and (select plataforma.papel_atual()) in ('dono', 'gerente'));
create policy "gestor_preferencias: cada um lê a sua" on public.gestor_preferencias
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and usuario_id = (select auth.uid())
    and (select plataforma.papel_atual()) in ('dono', 'gerente'));
create policy "gestor_avisos: cada um lê os seus" on public.gestor_avisos
  for select to authenticated
  using (loja_id = (select plataforma.loja_atual()) and usuario_id = (select auth.uid())
    and (select plataforma.papel_atual()) in ('dono', 'gerente'));

revoke all on public.gestor_inscricoes, public.gestor_preferencias, public.gestor_avisos from anon, authenticated;
grant select on public.gestor_inscricoes, public.gestor_preferencias, public.gestor_avisos to authenticated;

-- ---------------------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------------------

-- Nome de quem fez, pela equipe da loja; sem nome, a parte do e-mail antes do @.
create or replace function plataforma.nome_equipe(p_loja uuid, p_usuario uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(trim(u.nome), ''), split_part(u.email, '@', 1))
  from public.usuarios_loja u where u.loja_id = p_loja and u.usuario_id = p_usuario
$$;
revoke all on function plataforma.nome_equipe(uuid, uuid) from public, anon, authenticated;

-- Início de um dia no fuso da loja.
create or replace function plataforma.inicio_dia(p_dia date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select p_dia::timestamp at time zone 'America/Sao_Paulo'
$$;
revoke all on function plataforma.inicio_dia(date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Inscrição e preferências (dono e gerente)
-- ---------------------------------------------------------------------------

-- p: {endpoint, p256dh, auth, aparelho}. Se o aparelho já era de outra pessoa ou loja, passa a ser desta.
create or replace function public.inscrever_gestor(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_endpoint text := trim(coalesce(p ->> 'endpoint', ''));
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O app do gestor é de dono e gerente.');
  if v_endpoint !~ '^https://' or length(v_endpoint) > 1000
    or coalesce(p ->> 'p256dh', '') = '' or coalesce(p ->> 'auth', '') = '' then
    raise exception 'Inscrição inválida.' using errcode = 'P0001', hint = 'inscricao_invalida';
  end if;
  insert into public.gestor_inscricoes (tenant_id, loja_id, usuario_id, endpoint, p256dh, auth, aparelho)
  values (plataforma.tenant_atual(), plataforma.loja_atual(), auth.uid(), v_endpoint,
    left(p ->> 'p256dh', 200), left(p ->> 'auth', 100), left(nullif(trim(p ->> 'aparelho'), ''), 60))
  on conflict (endpoint) do update set
    tenant_id = excluded.tenant_id, loja_id = excluded.loja_id, usuario_id = excluded.usuario_id,
    p256dh = excluded.p256dh, auth = excluded.auth, aparelho = excluded.aparelho, criada_em = now();
end;
$$;

create or replace function public.remover_inscricao_gestor(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O app do gestor é de dono e gerente.');
  delete from public.gestor_inscricoes where endpoint = p_endpoint and usuario_id = auth.uid();
end;
$$;

-- Preferências da pessoa na loja atual, com os padrões quando ainda não salvou.
create or replace function public.preferencias_gestor()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g public.gestor_preferencias;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O app do gestor é de dono e gerente.');
  select * into g from public.gestor_preferencias where loja_id = plataforma.loja_atual() and usuario_id = auth.uid();
  return jsonb_build_object(
    'venda', coalesce(g.venda, true),
    'cancelamento', coalesce(g.cancelamento, true),
    'fechamento', coalesce(g.fechamento, true),
    'desconto', coalesce(g.desconto, false),
    'resumo_dia', coalesce(g.resumo_dia, false),
    'esconder_valores', coalesce(g.esconder_valores, false)
  );
end;
$$;

-- p: as chaves de preferencias_gestor(); a que faltar fica como está.
create or replace function public.salvar_preferencias_gestor(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a jsonb := public.preferencias_gestor() || (
    select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(coalesce(p, '{}'::jsonb)) e(k, v)
    where k in ('venda', 'cancelamento', 'fechamento', 'desconto', 'resumo_dia', 'esconder_valores') and jsonb_typeof(v) = 'boolean'
  );
begin
  insert into public.gestor_preferencias as g
    (loja_id, usuario_id, tenant_id, venda, cancelamento, fechamento, desconto, resumo_dia, esconder_valores, atualizado_em)
  values (plataforma.loja_atual(), auth.uid(), plataforma.tenant_atual(),
    (a ->> 'venda')::boolean, (a ->> 'cancelamento')::boolean, (a ->> 'fechamento')::boolean,
    (a ->> 'desconto')::boolean, (a ->> 'resumo_dia')::boolean, (a ->> 'esconder_valores')::boolean, now())
  on conflict (loja_id, usuario_id) do update set
    venda = excluded.venda, cancelamento = excluded.cancelamento, fechamento = excluded.fechamento,
    desconto = excluded.desconto, resumo_dia = excluded.resumo_dia, esconder_valores = excluded.esconder_valores,
    atualizado_em = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- Telas do app (só leitura, dono e gerente)
-- ---------------------------------------------------------------------------

-- Hoje: números do dia, comparação com o mesmo dia da semana passada até agora, caixa,
-- quanto entrou em cada forma e as 3 últimas vendas.
create or replace function public.gestor_hoje()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  c public.caixas;
  f public.caixas;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O app do gestor é de dono e gerente.');
  select * into c from public.caixas where loja_id = v_loja and estado = 'aberto';
  select * into f from public.caixas where loja_id = v_loja and estado = 'fechado' order by fechado_em desc limit 1;

  return jsonb_build_object(
    'loja', (select l.nome from public.lojas l where l.id = v_loja),
    'hoje', plataforma.numeros_periodo(v_loja, plataforma.inicio_dia(v_hoje), plataforma.inicio_dia(v_hoje + 1)) - 'lucro_bruto' - 'sem_custo',
    'anterior', plataforma.numeros_periodo(v_loja, plataforma.inicio_dia(v_hoje - 7), now() - interval '7 days') - 'lucro_bruto' - 'sem_custo',
    'caixa', case when c.id is null then null else jsonb_build_object(
      'aberto_em', c.aberto_em,
      'aberto_por', plataforma.nome_equipe(v_loja, c.aberto_por),
      'dinheiro', (plataforma.esperado_caixa(c.id) ->> 'dinheiro')::numeric
    ) end,
    'ultimo_fechamento', case when f.id is null then null else jsonb_build_object(
      'fechado_em', f.fechado_em, 'fechado_por', plataforma.nome_equipe(v_loja, f.fechado_por), 'diferenca', f.diferenca
    ) end,
    'formas', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', t.nome, 'valor', t.valor) order by t.valor desc), '[]'::jsonb)
      from (
        select coalesce(fp.nome, p.tipo) as nome, sum(p.valor - case when p.tipo = 'dinheiro' then v.troco else 0 end) as valor
        from public.vendas_pagamentos p
        join public.vendas v on v.id = p.venda_id
        left join public.formas_pagamento fp on fp.id = p.forma_id
        where v.loja_id = v_loja and v.estado = 'concluida' and v.criada_em >= plataforma.inicio_dia(v_hoje)
        group by 1
      ) t),
    'ultimas', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.criada_em desc), '[]'::jsonb)
      from (
        select v.id, v.numero, v.criada_em, v.total, vd.nome as vendedor
        from public.vendas v left join public.vendedores vd on vd.id = v.vendedor_id
        where v.loja_id = v_loja and v.estado = 'concluida' and v.criada_em >= plataforma.inicio_dia(v_hoje)
        order by v.criada_em desc limit 3
      ) x)
  );
end;
$$;

-- Vendas de um dia (padrão: hoje), concluídas e canceladas.
create or replace function public.gestor_vendas(p_dia date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_dia date := coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date);
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O app do gestor é de dono e gerente.');
  return jsonb_build_object(
    'dia', v_dia,
    'vendas', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.criada_em desc), '[]'::jsonb)
      from (
        select v.id, v.numero, v.criada_em, v.total, v.estado, vd.nome as vendedor,
          (select string_agg(distinct coalesce(fp.nome, p.tipo), ', ')
           from public.vendas_pagamentos p left join public.formas_pagamento fp on fp.id = p.forma_id
           where p.venda_id = v.id) as formas
        from public.vendas v left join public.vendedores vd on vd.id = v.vendedor_id
        where v.loja_id = v_loja and v.criada_em >= plataforma.inicio_dia(v_dia) and v.criada_em < plataforma.inicio_dia(v_dia + 1)
      ) x)
  );
end;
$$;

-- Detalhe de uma venda. Do cliente, só o primeiro nome.
create or replace function public.gestor_venda(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v public.vendas;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O app do gestor é de dono e gerente.');
  select * into v from public.vendas where id = p_id and loja_id = v_loja;
  if v.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'id', v.id, 'numero', v.numero, 'criada_em', v.criada_em, 'estado', v.estado,
    'subtotal', v.subtotal, 'desconto', v.desconto_itens + v.desconto_venda, 'total', v.total, 'troco', v.troco,
    'vendedor', (select vd.nome from public.vendedores vd where vd.id = v.vendedor_id),
    'registrada_por', plataforma.nome_equipe(v_loja, v.registrada_por),
    'desconto_liberado_por', plataforma.nome_equipe(v_loja, v.desconto_liberado_por),
    'cliente', (select split_part(trim(c.nome), ' ', 1) from public.clientes c where c.id = v.cliente_id),
    'cancelada_por', plataforma.nome_equipe(v_loja, v.cancelada_por),
    'cancelada_em', v.cancelada_em,
    'motivo_cancelamento', v.motivo_cancelamento,
    'itens', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'descricao', i.descricao, 'quantidade', i.quantidade, 'preco', i.preco_unitario, 'desconto', i.desconto, 'total', i.total
      ) order by i.descricao), '[]'::jsonb)
      from public.vendas_itens i where i.venda_id = v.id),
    'pagamentos', (
      select coalesce(jsonb_agg(jsonb_build_object('nome', coalesce(fp.nome, p.tipo), 'valor', p.valor, 'parcelas', p.parcelas)), '[]'::jsonb)
      from public.vendas_pagamentos p left join public.formas_pagamento fp on fp.id = p.forma_id
      where p.venda_id = v.id)
  );
end;
$$;

-- Resumo: últimos 7 dias contra os 7 anteriores, mês contra o mês anterior até o mesmo ponto,
-- vendas por vendedor no mês e os últimos 10 fechamentos de caixa.
create or replace function public.gestor_resumo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_mes date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  v_agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O app do gestor é de dono e gerente.');
  return jsonb_build_object(
    'semana', plataforma.numeros_periodo(v_loja, plataforma.inicio_dia(v_hoje - 6), plataforma.inicio_dia(v_hoje + 1)) - 'lucro_bruto' - 'sem_custo',
    'semana_anterior', plataforma.numeros_periodo(v_loja, plataforma.inicio_dia(v_hoje - 13), plataforma.inicio_dia(v_hoje - 6)) - 'lucro_bruto' - 'sem_custo',
    'mes', plataforma.numeros_periodo(v_loja, plataforma.inicio_dia(v_mes), plataforma.inicio_dia(v_hoje + 1)) - 'lucro_bruto' - 'sem_custo',
    'mes_anterior', plataforma.numeros_periodo(v_loja,
      (v_mes - interval '1 month') at time zone 'America/Sao_Paulo',
      least(v_agora - interval '1 month', v_mes::timestamp) at time zone 'America/Sao_Paulo') - 'lucro_bruto' - 'sem_custo',
    'vendedores', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.total desc), '[]'::jsonb)
      from (
        select coalesce(vd.nome, 'Sem vendedor') as nome, count(*)::int as vendas, sum(x.total) as total
        from public.vendas x left join public.vendedores vd on vd.id = x.vendedor_id
        where x.loja_id = v_loja and x.estado = 'concluida' and x.criada_em >= plataforma.inicio_dia(v_mes)
        group by vd.nome
      ) t),
    'fechamentos', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.fechado_em desc), '[]'::jsonb)
      from (
        select c.id, c.fechado_em, plataforma.nome_equipe(v_loja, c.fechado_por) as fechado_por,
          c.dinheiro_esperado as esperado, c.dinheiro_contado as contado, c.diferenca
        from public.caixas c
        where c.loja_id = v_loja and c.estado = 'fechado'
        order by c.fechado_em desc limit 10
      ) t)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Envio dos avisos (só o servidor, com a chave secreta)
-- ---------------------------------------------------------------------------

-- Dados do aviso e quem recebe. p_ref: a venda (venda, cancelamento, desconto), o caixa (fechamento)
-- ou a loja (resumo). Recebem dono e gerente ativos da loja, com o aviso ligado e aparelho inscrito,
-- menos quem fez a ação. Devolve null se não houver o que avisar.
create or replace function public.dados_aviso_gestor(p_tipo text, p_ref uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.vendas;
  c public.caixas;
  v_loja uuid;
  v_autor uuid;
  v_dados jsonb;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_tipo in ('venda', 'cancelamento', 'desconto') then
    select * into v from public.vendas where id = p_ref;
    if v.id is null then return null; end if;
    if p_tipo = 'venda' and v.estado <> 'concluida' then return null; end if;
    if p_tipo = 'cancelamento' and v.estado <> 'cancelada' then return null; end if;
    if p_tipo = 'desconto' and v.desconto_liberado_por is null then return null; end if;
    v_loja := v.loja_id;
    v_autor := case when p_tipo = 'cancelamento' then v.cancelada_por else v.registrada_por end;
    v_dados := jsonb_build_object(
      'numero', v.numero, 'total', v.total,
      'vendedor', (select split_part(trim(vd.nome), ' ', 1) from public.vendedores vd where vd.id = v.vendedor_id),
      'quem', split_part(plataforma.nome_equipe(v_loja, v_autor), ' ', 1),
      'liberado_por', split_part(plataforma.nome_equipe(v_loja, v.desconto_liberado_por), ' ', 1),
      'percentual', case when v.subtotal > 0 then round((v.desconto_itens + v.desconto_venda) / v.subtotal * 100) else 0 end);
  elsif p_tipo = 'fechamento' then
    select * into c from public.caixas where id = p_ref and estado = 'fechado';
    if c.id is null then return null; end if;
    v_loja := c.loja_id;
    v_autor := c.fechado_por;
    v_dados := jsonb_build_object(
      'total', (select coalesce(sum(x.total), 0) from public.vendas x where x.caixa_id = c.id and x.estado = 'concluida'),
      'diferenca', c.diferenca,
      'quem', split_part(plataforma.nome_equipe(v_loja, v_autor), ' ', 1));
  elsif p_tipo = 'resumo' then
    v_loja := p_ref;
    if not exists (select 1 from public.lojas l where l.id = v_loja) then return null; end if;
    v_dados := plataforma.numeros_periodo(v_loja, plataforma.inicio_dia(v_hoje), plataforma.inicio_dia(v_hoje + 1)) - 'lucro_bruto' - 'sem_custo';
  else
    return null;
  end if;

  return v_dados || jsonb_build_object(
    'tipo', p_tipo,
    'ref', p_ref,
    'loja_id', v_loja,
    'loja', (select l.nome from public.lojas l where l.id = v_loja),
    'destinatarios', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'usuario_id', u.usuario_id, 'tenant_id', u.tenant_id, 'endpoint', i.endpoint, 'p256dh', i.p256dh, 'auth', i.auth,
        'esconder_valores', coalesce(g.esconder_valores, false),
        -- Com mais de uma loja, o texto começa com o nome da loja.
        'varias_lojas', (select count(*) > 1 from public.usuarios_loja o
          where o.usuario_id = u.usuario_id and o.estado = 'ativo' and o.papel in ('dono', 'gerente'))
      )), '[]'::jsonb)
      from public.usuarios_loja u
      join public.gestor_inscricoes i on i.usuario_id = u.usuario_id and i.loja_id = u.loja_id
      left join public.gestor_preferencias g on g.loja_id = u.loja_id and g.usuario_id = u.usuario_id
      where u.loja_id = v_loja and u.estado = 'ativo' and u.papel in ('dono', 'gerente')
        and u.usuario_id is distinct from v_autor
        and case p_tipo
          when 'venda' then coalesce(g.venda, true)
          when 'cancelamento' then coalesce(g.cancelamento, true)
          when 'fechamento' then coalesce(g.fechamento, true)
          when 'desconto' then coalesce(g.desconto, false)
          when 'resumo' then coalesce(g.resumo_dia, false)
        end)
  );
end;
$$;

-- Lojas com alguém querendo o resumo do dia, para o agendamento das 20 h.
create or replace function public.lojas_resumo_gestor()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct g.loja_id from public.gestor_preferencias g
  join public.gestor_inscricoes i on i.loja_id = g.loja_id and i.usuario_id = g.usuario_id
  where g.resumo_dia
$$;

-- Guarda os avisos enviados (um por pessoa) e marca o envio nos aparelhos. Limpa os de mais de 30 dias.
-- p: [{usuario_id, tenant_id, loja_id, tipo, ref, texto, endpoints: [..]}]
create or replace function public.registrar_avisos_gestor(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.gestor_avisos (tenant_id, loja_id, usuario_id, tipo, ref, texto)
  select (a ->> 'tenant_id')::uuid, (a ->> 'loja_id')::uuid, (a ->> 'usuario_id')::uuid, a ->> 'tipo',
    nullif(a ->> 'ref', '')::uuid, left(a ->> 'texto', 300)
  from jsonb_array_elements(coalesce(p, '[]'::jsonb)) a;
  update public.gestor_inscricoes set ultimo_envio_em = now()
  where endpoint in (select jsonb_array_elements_text(a -> 'endpoints') from jsonb_array_elements(coalesce(p, '[]'::jsonb)) a);
  delete from public.gestor_avisos where criado_em < now() - interval '30 days';
end;
$$;

-- Aparelho que o serviço do navegador recusou (inscrição vencida ou cancelada).
create or replace function public.apagar_inscricao_gestor(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.gestor_inscricoes where endpoint = p_endpoint
$$;

-- Aviso de teste para a própria pessoa: só os aparelhos dela na loja atual.
create or replace function public.inscricoes_teste_gestor()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform plataforma.exigir_papel(array['dono', 'gerente'], 'O app do gestor é de dono e gerente.');
  return (
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', i.endpoint, 'p256dh', i.p256dh, 'auth', i.auth)), '[]'::jsonb)
    from public.gestor_inscricoes i where i.loja_id = plataforma.loja_atual() and i.usuario_id = auth.uid()
  );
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
    'public.inscrever_gestor(jsonb)',
    'public.remover_inscricao_gestor(text)',
    'public.preferencias_gestor()',
    'public.salvar_preferencias_gestor(jsonb)',
    'public.gestor_hoje()',
    'public.gestor_vendas(date)',
    'public.gestor_venda(uuid)',
    'public.gestor_resumo()',
    'public.inscricoes_teste_gestor()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'public.dados_aviso_gestor(text, uuid)',
    'public.lojas_resumo_gestor()',
    'public.registrar_avisos_gestor(jsonb)',
    'public.apagar_inscricao_gestor(text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;
