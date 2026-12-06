# Kynovia Store: design do sistema

Versão de 26/11/2026. Documento vivo: ajuste quando uma decisão mudar.

## 1. Escopo
Base da plataforma: multitenancy, identidade, onboarding, e-mail e arquitetura. Cada módulo funcional tem especificação própria em `docs/modulos/`.

Premissas:
- A Kynovia é dona da plataforma e revende para outras lojas.
- A primeira loja é o tenant piloto, sem CNPJ até janeiro.
- Equipe: 2 desenvolvedores com Claude Code. Prazo de lançamento: 12/12/2026.

## 2. Multitenant
- Hierarquia: tenant, depois loja (unidade), depois usuários e dados de negócio.
- Um projeto Supabase para homologação e outro para produção. Todas as lojas do produto ficam dentro de cada projeto.
- Toda tabela de negócio tem `tenant_id`. Tabelas com dados de loja também têm `loja_id`.
- O isolamento é feito por RLS, com base no tenant do usuário logado.
- Dados da plataforma (tenants, planos, convites, auditoria) ficam em schema separado, com acesso restrito à equipe Kynovia.
- Chaves de serviço só no servidor.

## 3. Papéis
| Papel | Pode | Não pode |
|---|---|---|
| Admin Kynovia | Criar tenants, ver planos, dar suporte | Ver dados de negócio de um tenant sem registro de acesso |
| Dono | Tudo no tenant: convidar usuários, configurar e-mail, ver relatórios | Alterar dados da Kynovia |
| Gerente | Cadastro, estoque, despesas, DRE, relatórios, descontos acima do limite | Alterar configuração do tenant ou convidar dono |
| Caixa | PDV, consulta de produto, venda, recibo | Cancelar venda fechada, dar desconto acima do limite, ver DRE |

- Acesso de admin Kynovia a dados de tenant fica em log de auditoria, com motivo.
- Remover um usuário revoga a sessão dele no mesmo dia.

## 4. Autenticação
- Login por e-mail e senha, e por Google, ambos pelo Supabase Auth.
- Admin Kynovia entra com conta Google do Workspace da Kynovia. Só o domínio da Kynovia vale para o papel de plataforma.
- Dono entra com qualquer conta. O primeiro acesso cria a loja no onboarding.
- Demais usuários entram só por convite. O login precisa ter o mesmo e-mail convidado.
- Convite expira em 7 dias e pode ser reenviado.
- `tenant_id` e papel entram no token da sessão por um hook de autenticação.

## 5. Onboarding
Estados da loja: configurando, ativo e suspenso (suspenso entra na V3).

Etapas:
1. Conta do dono, com login.
2. Dados da loja: nome, CPF ou CNPJ, endereço, telefone e logo.
3. Fiscal: CPF agora. Emissão fiscal fica desligada até haver CNPJ.
4. Equipe: convites de gerente e caixas.
5. E-mail de envio: nome do remetente e e-mail de resposta.
6. Catálogo: importação por planilha ou cadastro manual.
7. Despesas: lista padrão de categorias, editável.
8. Ativação: checklist com pelo menos um caixa, um produto e uma forma de pagamento.

Ao criar a loja, o sistema já provisiona categorias de despesa, formas de pagamento e e-mail padrão.

## 6. E-mail (Resend)
- Uma conta Resend da Kynovia. Todos os tenants enviam por ela.
- Domínio de envio verificado pela Kynovia. Cada loja aparece como nome do remetente, com e-mail de resposta da própria loja.
- Domínio próprio da loja é opcional e entra na V1.
- Chave da API só no servidor.
- Todo envio passa por uma função de servidor, que grava tenant, destinatário, tipo, status e id da Resend.
- Webhooks da Resend atualizam o status para entregue, rejeitado ou bounce.
- Limite mensal de envios por tenant, controlado pela Kynovia.
- E-mail só é enviado se o cliente informou o endereço e autorizou o recebimento. O consentimento fica registrado na venda.

## 7. Direção visual
Segue o design system da Kynovia, com tokens do `src/index.css` do Clinova.
- Barra lateral navy de 220 px, fundo `#0a2540`, item ativo em `#635bff`.
- Fundo `#f6f9fc`, cards brancos com raio de 10 px, botões de 6 px, modais de 20 px.
- Títulos em DM Sans semibold, corpo em Inter, IDs em monoespaçada.
- Sucesso `#0e7a45`, atenção `#925000`, erro `#df1b41`. Estado nunca fica só na cor.
- Cada tela tem cabeçalho com uma ação principal, filtros logo abaixo e tabela ou cards.
- Estados obrigatórios: carregamento, vazio com ação, erro com nova tentativa e sem permissão.
- Onboarding em etapas, num cartão centralizado, com indicador de progresso.

## 8. Arquitetura
| Camada | Tecnologia |
|---|---|
| Interface | Next.js na Vercel, como PWA. Responsiva para notebook e tablet |
| Banco | Postgres no Supabase, com RLS |
| Autenticação | Supabase Auth, com e-mail e senha e Google |
| Armazenamento | Supabase Storage, com fotos em `tenant/produto/arquivo` |
| Processos | Edge Functions do Supabase |
| E-mail | Resend |

Fora do MVP: operação offline. O PDV exige conexão, e o celular serve de reserva.

## 9. Mapa de módulos
| Módulo | Versão | Conteúdo |
|---|---|---|
| M1 Identidade e onboarding | MVP, 12/12 | Login, convites, papéis, assistente de loja. Configurações da loja em `docs/modulos/m1-configuracoes.md` |
| M2 Catálogo | MVP, 12/12 | Produtos, variações por volume, EAN, foto, custo, tipo, carga por planilha |
| M3 Estoque | MVP, 12/12 | Entrada, contagem inicial, saldo por variação e por local, transferência entre locais, movimentos, baixa por perda com aprovação |
| M4 PDV | MVP, 12/12 | Venda, pagamentos, fiado, kits, combos e itens de presente. Controle de fiado em `docs/modulos/m4-fiado.md`. Vitrine em `docs/modulos/m4-vitrine.md` |
| M5 Recibos | MVP, 12/12 | Recibo digital por link, e-mail automático e envio manual pelo WhatsApp. Especificação em `docs/modulos/m5-recibos.md` |
| M6 Equipe e comissão | MVP, 12/12 | Vendedores, comissão por venda |
| M7 Despesas e DRE | MVP, 12/12 | Categorias, despesas recorrentes, DRE pelo caixa, linhas de perdas e de diferença de estoque |
| M8 Painel e compras | MVP, 12/12 | Painel do dono, Início do caixa, ranking, margem, produtos parados, reposição. Especificação em `docs/modulos/m8-painel-compras.md`. Relatórios de venda e estoque em `docs/modulos/m8-relatorios.md` |
| M9 Trocas | MVP, 12/12 | Troca e devolução, com regra de produto lacrado |
| M10 NFC-e | V1, jan | Emissão fiscal, quando houver CNPJ |
| M11 E-commerce e Mercado Livre | V1, jan/fev | Loja virtual com o mesmo estoque |
| M12 Domínio próprio de e-mail | V1 | Registros DNS feitos pela loja |
| M13 App do gestor | Fase 1, 15/12 | Kynovia Loja Gestor: app instalável só de leitura para dono e gerente, com avisos de venda no celular. Especificação em `docs/modulos/m13-app-gestor.md` |
| M14 Multilojas | V2 | Filiais e transferência entre lojas |
| M15 Fracionamento e testers | V2 | Decant, controle de testers, perda |
| M16 CRM, fidelidade e crediário | V2 | Perfil olfativo, recompra, pontos, crediário com juros |
| M17 Financeiro avançado | V3 | Custo de dinheiro, planos de despesa, competência |
| M18 Assinatura e cobrança | V3 | Planos da Kynovia, cobrança, estado suspenso |
| M19 Conexão com a Aura IA | Fase A após o piloto | WhatsApp automático pela Aura: número da loja, consentimento e recibo automático. Especificação em `docs/modulos/m19-aura-whatsapp.md` |

## 10. Decisões
- [x] E-mail: Resend, com remetente da Kynovia no lançamento.
- [x] Banco: um projeto Supabase para homologação e outro para produção.
- [x] Login: e-mail e senha, e Google.
- [x] WhatsApp: pela Aura, e não pela Zernio direto.
- [ ] Stack Next.js na Vercel: confirmar com os dois desenvolvedores.
- [ ] Conta Resend da Kynovia: definir quem cria e guarda a chave, e o domínio a verificar.
- [ ] Onboarding assistido no lançamento. Self-service entra na V1.
- [ ] Piloto sem cobrança até a V3.
