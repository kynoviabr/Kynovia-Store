# M1: Configurações da loja

Versão: MVP, lançamento em 12/12/2026. Reúne num só menu o que hoje está espalhado por PDV, Equipe, Comissões, Estoque, Produtos, Despesas e o assistente inicial.

Decisões fechadas em 04/12/2026 (lista no fim).

## Objetivo
O dono achar num lugar só tudo o que se configura uma vez e muda pouco: dados da loja, formas de pagamento, regras do PDV, pessoas, locais, marcas e categorias. O menu do dia a dia fica só com o que se usa para vender e controlar.

## O problema
- As configurações estavam em seis telas diferentes, cada uma escondida num módulo.
- Depois que a loja fica ativa, o assistente inicial não abre mais. Não havia como corrigir nome, documento, endereço, telefone, logo ou o e-mail de resposta da loja.

## Menu
Item **Configurações**, com ícone de engrenagem, no fim do menu lateral, separado dos itens do dia a dia. Abre uma página com as seções e cada seção abre a sua tela.

| Seção | Tela | Endereço | Quem |
|---|---|---|---|
| Loja | Dados da loja (nome, documento, telefone, endereço, logo) | `/configuracoes/loja` | Dono |
| Loja | E-mail (nome do remetente e e-mail de resposta) | `/configuracoes/email` | Dono |
| Vendas e PDV | Formas de pagamento, desconto máximo, prazo de troca e taxas da maquininha | `/configuracoes/vendas` | Dono |
| Pessoas | Equipe: usuários, convites e papéis | `/configuracoes/equipe` | Dono |
| Pessoas | Vendedores e comissão | `/configuracoes/vendedores` | Dono |
| Estoque e catálogo | Locais de estoque | `/configuracoes/locais` | Dono |
| Estoque e catálogo | Marcas | `/configuracoes/marcas` | Dono e gerente |
| Financeiro | Categorias de despesa | `/configuracoes/categorias` | Dono e gerente |
| Minha conta | PIN de liberação | `/configuracoes/minha-conta` | Dono e gerente |

- O gerente vê o menu só com Marcas, Categorias e Minha conta. O caixa não vê o menu.
- Abrir pelo endereço uma tela que o papel não pode mostra "Sem permissão".

## O que muda nas outras telas
- **Equipe** sai do menu principal.
- Endereços antigos levam para a tela nova: `/pdv/configuracao` → Vendas e PDV, `/equipe` → Equipe, `/comissoes/vendedores` → Vendedores, `/estoque/locais` → Locais.
- Atalhos ficam onde a pessoa precisa no meio do trabalho: "Configurar" no PDV, "Vendedores e percentuais" em Comissões, "Locais" em Estoque. As janelas de Marcas (Produtos) e Categorias (Despesas) continuam como atalho.
- Continuam onde estão, porque são do dia a dia: mínimo de estoque de cada produto (Estoque) e despesas recorrentes (Despesas).
- O administrativo da Kynovia (`/plataforma`) não entra: é da Kynovia, não da loja.

## Dados
- Nenhuma tabela nem função nova. As telas usam as mesmas regras do banco de hoje.
- Dados da loja e e-mail gravam em `lojas`, pela regra "dono edita" que já existe. As validações são as mesmas do assistente inicial.

## Estados de tela
- Carregando, erro com "Tentar de novo" e sem permissão em todas as telas.
- Salvar mostra "Salvo." perto do botão; erro aparece perto do campo.

## Critérios de aceite
- [ ] O dono abre Configurações e chega a todas as telas da tabela.
- [ ] O gerente vê só Marcas, Categorias e Minha conta; o caixa não vê o menu.
- [ ] O dono corrige o telefone da loja em Dados da loja, e o recibo passa a mostrar o novo.
- [ ] Os endereços antigos abrem a tela nova.
- [ ] Equipe não aparece mais no menu principal.

## Decisões fechadas (04/12/2026)
1. **Menu.** "Configurações", no fim do menu lateral.
2. **Mover, não duplicar.** As telas vão para Configurações; os endereços antigos redirecionam e ficam atalhos onde fizer sentido.
3. **Equipe** sai do menu principal e vai para Configurações › Pessoas.
4. **Gerente** vê Marcas, Categorias e Minha conta. O resto é do dono. O caixa não vê o menu.
5. **Dados da loja** ganham tela de edição agora.
6. **Mínimo de estoque e despesas recorrentes** ficam onde estão.
