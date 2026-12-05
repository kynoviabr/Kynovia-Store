# Kynovia Store: instruções para o Claude Code

Produto SaaS de gestão para lojas de varejo, começando por perfumarias. Mantido pela Kynovia e revendido a outras lojas. A primeira loja é o piloto, com lançamento em 12/12/2026.

## Leia antes de qualquer tarefa
- `docs/01-design-sistema.md`: arquitetura, multitenant, papéis, onboarding, e-mail e mapa de módulos.
- Especificação do módulo em que você vai trabalhar, em `docs/modulos/`.

## Regras de produto
- Multitenant: toda tabela de negócio tem `tenant_id`. Tabelas com dados de loja também têm `loja_id`.
- Isolamento por Row Level Security no Supabase. A permissão de tela nunca substitui a regra no banco.
- O cliente nunca envia `tenant_id` como fonte de verdade. O valor vem da sessão.
- Login por e-mail e senha e por Google, ambos pelo Supabase Auth.
- Convites: só usuários convidados entram na loja. Mudança de papel ou remoção vale no próximo acesso.
- E-mail transacional pela Resend, sempre pelo servidor. A chave nunca vai para o navegador.
- WhatsApp: o envio automatizado passa pela Aura, nunca direto pela Zernio.

## Regras de código
- Next.js com TypeScript, Tailwind CSS, shadcn/ui e Lucide.
- Nunca usar hex direto em página. Usar tokens semânticos de `docs/01-design-sistema.md`.
- Textos de interface em português do Brasil, em linguagem simples. Comentários no código também em português.
- Datas em `dd/MM/yyyy`, horários em 24 h, moeda em `R$`.
- Toda tela tem estados de carregamento, vazio, erro com nova tentativa e sem permissão.
- Formulários: rótulos visíveis, campo obrigatório marcado, erro perto do campo, proteção contra duplo envio.
- Migrações versionadas no repositório. Nunca alterar uma migração já aplicada.
- Nenhuma chave, senha ou token no código ou no repositório. Use variáveis de ambiente.

## Ambientes e fluxo
- Branch `homolog` publica em homologação. Branch `main` publica em produção.
- Dois projetos Supabase: homologação e produção. Nunca rodar migração de teste em produção.
- Merge só com pedido explícito. Pull request sempre passa por revisão.

## Comandos
- Instalar: `npm install`
- Testes: `npm test`
- Tipos: `npm run typecheck`
- Lint: `npm run lint`

## Não fazer
- Não criar um segundo componente equivalente a um existente sem justificar a lacuna.
- Vidro, desfoque e sombra em camadas só nas camadas flutuantes (navegação, menus, janelas, avisos) e nas telas de entrada. Conteúdo operacional (tabelas, formulários, PDV, relatórios) em superfície sólida. Gradiente só como luz de fundo nas telas de entrada. Ver `docs/ux/modernizacao-ux-cx.md`.
- Não guardar dados de cliente em localStorage.
