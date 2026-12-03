-- Dados de teste do ambiente LOCAL (supabase db reset). Nunca rodar em homologação ou produção.
--
-- Loja de teste: "Perfumaria Piloto", com convite de dono para dono@piloto.test.
-- Usuários de teste, criados pela tela /criar-conta com a senha Teste1234:
--   dono@piloto.test   -> aceita o convite de dono (link impresso abaixo)
--   caixa@piloto.test  -> convidado pelo dono na etapa 4
-- O link do convite do dono aparece no log do reset:
--   http://localhost:3000/convite/<token>
--
-- Admin Kynovia local: crie admin@kynovia.test em /criar-conta (senha Teste1234) e rode
-- no banco local o bloco "Admin Kynovia local" do fim deste arquivo, que simula o login
-- Google do domínio kynovia.test (o Google não está configurado no ambiente local).

insert into plataforma.configuracoes (chave, valor) values ('dominio_admin', 'kynovia.test')
  on conflict (chave) do update set valor = excluded.valor;

do $$
declare
  r jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  r := public.admin_criar_tenant('Perfumaria Piloto', 'dono@piloto.test');
  raise notice 'Convite do dono: http://localhost:3000/convite/%', r ->> 'token';
end $$;

-- Admin Kynovia local (rodar à mão depois de criar admin@kynovia.test):
-- insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
--   select 'google-' || id, id, jsonb_build_object('email', email, 'sub', 'google-' || id), 'google', now(), now(), now()
--   from auth.users where email = 'admin@kynovia.test';
-- insert into plataforma.admins_kynovia (usuario_id) select id from auth.users where email = 'admin@kynovia.test';
