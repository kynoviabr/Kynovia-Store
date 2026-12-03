# M8: Painel e compras

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md` e dos módulos M3, M4, M6, M7 e M9, que já gravam tudo o que o painel mostra.

Especificação de 03/12/2026, com as decisões fechadas no mesmo dia.

## Objetivo
O dono abrir o sistema e saber em um minuto como a loja está: quanto vendeu, o que precisa da atenção dele hoje, o que vende bem, o que está parado e o que precisa comprar. O M8 não cria cadastro novo. Ele lê o que os outros módulos já gravam.

## Escopo do MVP
- Painel do dono na tela Início: números do dia e do mês, e a lista "Precisa da sua atenção".
- Início simples para o caixa, sem valores da loja.
- Ranking de produtos, por quantidade e por valor, no período escolhido.
- Margem por produto: preço pago, custo e lucro bruto.
- Produtos parados: com saldo e sem venda há muito tempo.
- Reposição: o que está abaixo do mínimo, com a quantidade sugerida e o último fornecedor.

Fora do MVP:
- Pedido de compra formal ao fornecedor, com estados e recebimento ligado à entrada.
- Metas de venda.
- Alerta no celular (M13).
- Gráficos de várias lojas juntas (M14).
- Curva ABC e previsão de demanda.

## Conceitos
- **Venda do período:** vendas concluídas, sem as canceladas, pelo valor total da venda. É o número do balcão, diferente da receita do DRE, que segue o regime de caixa (o fiado entra só quando é pago).
- **Margem:** preço pago pelo item (já com os descontos) menos o custo gravado na venda, dividido pelo preço pago.
- **Markup:** preço pago menos o custo, dividido pelo custo. Mostrado ao lado da margem porque as duas contas costumam ser confundidas.
- **Produto parado:** variação com saldo maior que zero e nenhuma venda nos últimos N dias.
- **Mínimo:** a quantidade definida no M3 para cada variação. Abaixo dele, a variação entra na reposição.

## Painel do dono (Início)

### Números no topo
| Número | De onde vem | Comparação |
|---|---|---|
| Vendas de hoje | Total das vendas concluídas hoje | Mesmo dia da semana passada |
| Número de vendas e ticket médio de hoje | Vendas de hoje | Mesmo dia da semana passada |
| Vendas do mês | Total do mês até hoje | Mês anterior até o mesmo dia |
| Lucro bruto do mês | Vendas do mês menos o custo gravado, menos devoluções | Mês anterior até o mesmo dia |
| Caixa | Aberto ou fechado, com o valor esperado na gaveta | — |

Abaixo dos números, um gráfico de barras simples com as vendas de cada dia do mês.

### Precisa da sua atenção
Cada item aparece só quando há algo a fazer, com o número e um link para a tela que resolve:
- Perdas aguardando aprovação (M3).
- Contas a pagar vencidas e as que vencem nos próximos 7 dias (M7).
- Fiados vencidos, com o total em aberto (M4).
- Variações abaixo do mínimo (M3), com link para a reposição.
- Itens vendidos sem custo no mês, que distorcem a margem e o DRE (M2, M7).
- Caixa aberto desde um dia anterior, esquecido sem fechamento (M4).
- Ajustes de estoque da semana, com quem fez e o valor ao custo (decisão do M3).
- Itens da configuração da loja que faltam (o checklist do M1), enquanto a loja não estiver ativa.

Sem nenhum item: "Tudo em dia".

### Mais vendidos e vendedores
- Os 5 produtos mais vendidos do mês, por valor, com link para o ranking completo.
- Vendas do mês por vendedor, com link para Comissões (M6).

### Regras
- Ao abrir o painel no mês novo, as despesas recorrentes geram a conta do mês (regra do M7, a mesma função de Despesas).
- O painel é carregado ao abrir a tela e tem o botão "Atualizar". Não atualiza sozinho.
- Datas e meses no fuso da loja (America/Sao_Paulo).
- Gerente vê o mesmo painel que o dono.

## Início do caixa
- Situação do caixa: aberto ou fechado, com o botão para abrir ou ir para o PDV.
- As vendas que ele fez hoje: quantidade e total.
- As perdas que ele enviou e o estado de cada uma.
- Sem o total da loja, a margem, o lucro ou as contas a pagar.

## Relatórios

### Ranking de produtos
- Período: hoje, 7 dias, mês atual, mês anterior ou datas escolhidas.
- Por variação, com o produto: quantidade vendida, valor vendido, participação no total, quantidade devolvida.
- Ordena por valor ou por quantidade. Filtro por categoria e por marca.
- Kits aparecem como kit, e não pelos componentes.

### Margem
- Mesmo período e filtros do ranking.
- Por variação: valor vendido, custo, lucro bruto, margem em % e markup em %.
- Margem = lucro bruto ÷ valor vendido (quanto do preço é lucro). Markup = lucro bruto ÷ custo (quanto foi somado ao custo). Custo de R$ 40 vendido a R$ 100: margem de 60% e markup de 150%. A tela explica os dois.
- Variações com itens vendidos sem custo aparecem marcadas "sem custo", fora do total da margem.
- Linha de total no fim.

### Produtos parados
- Variações com saldo e sem venda há 30, 60 ou 90 dias (o usuário escolhe).
- Só entra variação que já tinha estoque antes do período, para um produto recém-chegado não aparecer como parado.
- Mostra: saldo, valor parado ao custo, data da última venda (ou "nunca vendeu") e data da última entrada.
- Total do valor parado no topo.

### Reposição
- Variações abaixo do mínimo, mais as que vão ficar abaixo em breve pela média de venda.
- Para cada uma: saldo na loja, saldo nos outros locais, mínimo, venda dos últimos 30 dias, quantidade sugerida, último fornecedor e último custo (da última entrada no M3).
- Quantidade sugerida: o necessário para cobrir 30 dias de venda e ainda ficar no mínimo, menos o saldo de todos os locais. Se o depósito tem saldo, a sugestão é transferir antes de comprar.
- O usuário pode mudar a quantidade na tela antes de baixar a lista.
- Agrupada por fornecedor. "Baixar planilha" em CSV e "Copiar texto" para colar no WhatsApp do fornecedor.

## Dados
- Nenhuma tabela nova. Tudo é calculado na hora por funções do banco a partir de vendas, itens, custos, devoluções, saldos, movimentos, entradas, perdas, fiados, despesas e caixas.
- Funções novas, todas `security definer` com checagem de papel:
  - `painel()`: números, gráfico do mês e lista de atenção (dono e gerente).
  - `painel_caixa()`: o resumo do caixa logado.
  - `ranking_produtos(inicio, fim, filtros)` e `margem_produtos(inicio, fim, filtros)`.
  - `produtos_parados(dias)`.
  - `sugestao_reposicao(dias_cobertura)`.
- Índices novos, se as consultas pedirem: vendas por loja e data, itens por variação.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Ver o painel completo | Sim | Sim | Não |
| Ver o Início do caixa | — | — | Sim |
| Ver ranking, margem e parados | Sim | Sim | Não |
| Ver e baixar a reposição | Sim | Sim | Não |

## Telas
1. **Início** (`/inicio`): o painel do dono ou o Início do caixa, conforme o papel.
2. **Relatórios** (`/relatorios`): abas Ranking, Margem e Parados, com "Baixar planilha" em CSV.
3. **Reposição** (`/estoque/reposicao`): nova aba dentro de Estoque.

## Estados de tela
- Carregamento: esqueleto nos números, no gráfico e nas listas.
- Loja sem vendas ainda: "Nenhuma venda ainda", com o botão para o PDV.
- Período sem vendas no ranking ou na margem: "Nenhuma venda neste período".
- Nada para repor: "Nenhum produto abaixo do mínimo".
- Erro: mensagem e botão de tentar de novo.
- Sem permissão: caixa tentando abrir Relatórios ou Reposição.

## Critérios de aceite
- [ ] Vendas de R$ 100 e R$ 50 hoje, e uma de R$ 30 cancelada: vendas de hoje R$ 150, 2 vendas, ticket médio R$ 75.
- [ ] A comparação usa o mesmo dia da semana passada e o mês anterior até o mesmo dia.
- [ ] Uma perda pendente, uma conta vencida e um fiado vencido aparecem em "Precisa da sua atenção", e somem quando resolvidos.
- [ ] Abrir o painel no mês novo gera as contas das recorrentes uma única vez.
- [ ] Produto vendido a R$ 100 com custo R$ 40 tem margem de 60%. Item sem custo fica fora da margem e é contado no aviso.
- [ ] Variação com saldo 3 e última venda há 70 dias aparece em parados de 60 dias e não em parados de 90.
- [ ] Mínimo 5, saldo 2 na loja, venda de 10 em 30 dias: sugestão 13. Com 4 no depósito, sugere transferir 4 e comprar 9.
- [ ] O caixa não lê o painel, o ranking, a margem nem a reposição, testado no banco.
- [ ] Usuário de um tenant não lê dados de outro, testado no banco.

## Decisões
- [x] **Número de vendas no painel:** o total vendido no balcão, com a legenda "vendido" e o link "Ver DRE" para o resultado pelo regime de caixa (03/12/2026).
- [x] **Início do caixa:** mostra só as vendas dele, sem o total da loja (03/12/2026).
- [x] **Comparação:** hoje contra o mesmo dia da semana passada; o mês contra o mês anterior até o mesmo dia (03/12/2026).
- [x] **Produtos parados:** 60 dias por padrão, com a escolha entre 30, 60 e 90 (03/12/2026).
- [x] **Reposição:** cobre 30 dias de venda e mantém o mínimo, descontando o saldo de todos os locais, com a transferência do depósito antes da compra. Sem pedido de compra formal no MVP: planilha e texto para o WhatsApp do fornecedor (03/12/2026).
- [x] **Telas:** ranking, margem e parados em "Relatórios", item novo do menu oculto para o caixa; reposição como aba de Estoque (03/12/2026).
- [x] **Atualização:** ao abrir a tela, com o botão "Atualizar", sem tempo real (03/12/2026).
- [x] **Gráfico:** um só, de barras com as vendas por dia do mês, nos tokens do design (03/12/2026).
