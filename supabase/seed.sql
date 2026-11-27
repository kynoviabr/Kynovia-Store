-- Dados de teste do ambiente LOCAL (supabase db reset). Nunca rodar em homologação ou produção.
--
-- Loja de teste: "Perfumaria Piloto", com convite de dono para dono@piloto.test.
-- Usuários de teste, criados pela tela /criar-conta com a senha Teste1234:
--   dono@piloto.test   -> aceita o convite de dono (link impresso abaixo)
--   caixa@piloto.test  -> convidado pelo dono na etapa 4
-- O link do convite do dono aparece no log do reset:
--   http://localhost:3000/convite/<token>

do $$
declare
  r jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.admin_criar_tenant('Perfumaria Piloto', 'dono@piloto.test');
  raise notice 'Convite do dono: http://localhost:3000/convite/%', r ->> 'token';
end $$;
