# M1: como implantar e testar

Versão de 26/11/2026.

## Desenvolvimento local

1. `supabase start` (precisa do Docker). As portas deste projeto ficam na faixa 563xx para não conflitar com outros projetos locais.
2. `.env.development.local` aponta o `npm run dev` para o Supabase local. O `.env.local` guarda os valores de homologação.
3. `npm run db:reset` recria o banco com as migrações e o `supabase/seed.sql`, que cria a loja de teste e imprime o link do convite do dono.
4. `npm test` roda os testes de RLS e regras do M1 (pgTAP, `supabase/tests`).
5. `npm run db:types` regenera `src/lib/supabase/database.types.ts` depois de mudar o banco.

E-mails locais (confirmação, recuperação de senha) aparecem no Mailpit: http://127.0.0.1:56324.

## Homologação (projeto `lsabaznwjmensjitlfos`)

Passos que dependem de acesso ao projeto:

1. Ligar o projeto e aplicar as migrações:
   ```bash
   supabase link --project-ref lsabaznwjmensjitlfos
   supabase db push
   ```
   Nunca rodar `supabase/seed.sql` em homologação ou produção.
2. Authentication > URL Configuration:
   - Site URL: a URL de homologação na Vercel.
   - Redirect URLs: `<url-homolog>/auth/callback` e `http://localhost:3000/auth/callback`.
3. Authentication > Providers > Google: ligar e colar o Client ID e o Secret do Google Cloud.
   No Google Cloud, o redirect autorizado é `https://lsabaznwjmensjitlfos.supabase.co/auth/v1/callback`.
4. Authentication > Hooks > Custom Access Token: Postgres, função `plataforma.custom_access_token_hook`.
5. Authentication > Policies: senha mínima de 8 caracteres, com letras e números.
6. Vercel (projeto de homologação): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` e, quando a conta Resend existir, `RESEND_API_KEY` e `RESEND_FROM`.
7. Equipe Kynovia (SQL Editor do projeto):
   ```sql
   insert into plataforma.configuracoes (chave, valor) values ('dominio_admin', '<dominio-do-workspace>');
   -- depois que a pessoa entrar uma vez com o Google do Workspace:
   insert into plataforma.admins_kynovia (usuario_id) select id from auth.users where email = '<email>';
   ```

## Criar a loja piloto

No MVP o onboarding é assistido: a equipe Kynovia cria a loja e convida o dono pela tela `/plataforma`.
Quem tem o papel de admin Kynovia (passo 7 acima) cai nessa tela ao entrar. Ali dá para criar a loja,
copiar ou reenviar o convite do dono e acompanhar em que etapa cada loja está.

Sem admin configurado, dá para criar pelo SQL Editor:

```sql
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select public.admin_criar_tenant('Nome da loja', 'email-do-dono@exemplo.com');
```

O resultado traz o `token`. O link do convite é `<url-homolog>/convite/<token>`.

## Pendências conhecidas

- Ativação da loja exige um produto: depende do M2 (Catálogo). A função `checklist_ativacao` já confere `public.produtos` quando a tabela existir.
- Envio de convite por e-mail depende da conta Resend da Kynovia. Sem ela, a tela mostra o link para copiar.
- Registro de envios e webhooks da Resend ficam para o módulo de e-mail.
- Registro de acesso de admin com motivo: a função `admin_registrar_acesso` existe; a interface entra quando houver tela de suporte com dados do tenant.
