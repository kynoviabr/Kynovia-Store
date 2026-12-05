-- Central de atenção na barra superior (docs/ux/modernizacao-ux-cx.md, Fase 2, item 9).
-- Contagens leves, para rodar em toda tela. O "Precisa da sua atenção" do Início continua no painel().
-- Caixa vê só o que é dele: caixa sem fechamento e fiado vencido.
-- Dono e gerente veem também perdas pendentes, contas vencidas e produtos abaixo do mínimo.

create or replace function public.central_atencao()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loja uuid := plataforma.loja_atual();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_gestao boolean;
  v_resultado jsonb;
begin
  perform plataforma.exigir_papel(array['dono', 'gerente', 'caixa'], 'Entre na loja para ver os avisos.');
  v_gestao := plataforma.papel_atual() in ('dono', 'gerente');

  v_resultado := jsonb_build_object(
    'caixa_esquecido', (
      select c.aberto_em from public.caixas c
      where c.loja_id = v_loja and c.estado = 'aberto'
        and (c.aberto_em at time zone 'America/Sao_Paulo')::date < v_hoje
      limit 1),
    'fiados_vencidos', (
      select jsonb_build_object('quantidade', count(*)::int, 'valor', coalesce(sum(f.valor - f.recebido), 0))
      from public.fiados f where f.loja_id = v_loja and f.estado = 'aberto' and f.vencimento < v_hoje)
  );

  if v_gestao then
    v_resultado := v_resultado || jsonb_build_object(
      'perdas_pendentes', (
        select count(*)::int from public.perdas p where p.loja_id = v_loja and p.estado = 'pendente'),
      'contas_vencidas', (
        select jsonb_build_object('quantidade', count(*)::int, 'valor', coalesce(sum(d.valor_previsto), 0))
        from public.despesas d where d.loja_id = v_loja and d.estado = 'a_pagar' and d.vencimento < v_hoje),
      'abaixo_minimo', (
        select count(*)::int
        from public.variacoes_estoque e
        join public.variacoes va on va.id = e.variacao_id
        left join (select s.variacao_id, sum(s.quantidade) as qtd from public.saldos s where s.loja_id = v_loja group by 1) t
          on t.variacao_id = e.variacao_id
        where e.loja_id = v_loja and va.ativo and coalesce(t.qtd, 0) < e.minimo)
    );
  end if;

  return v_resultado;
end;
$$;

revoke all on function public.central_atencao() from public, anon;
grant execute on function public.central_atencao() to authenticated;
