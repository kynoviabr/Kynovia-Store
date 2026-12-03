# M7: Despesas e DRE

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md` e dos módulos M3, M4, M6 e M9, que já gravam o que o DRE usa.

Especificação de 02/12/2026, com as decisões fechadas no mesmo dia.

## Objetivo
O dono saber, mês a mês, quanto a loja vendeu, quanto custou o que foi vendido, quanto gastou para funcionar e quanto sobrou, sem planilha à parte. As despesas são lançadas aqui; o resto o sistema já sabe.

## Escopo do MVP
- Lançamento de despesas: categoria, descrição, valor, data do pagamento e forma.
- Despesas recorrentes (aluguel, internet, salários), que viram contas a pagar todo mês.
- Contas a pagar com vencimento, e a baixa quando são pagas.
- Categorias de despesa editáveis (a lista padrão vem do M1).
- DRE mensal pelo regime de caixa, com comparação com o mês anterior.
- Detalhe de cada linha do DRE (de onde veio o número).

Fora do MVP:
- Regime de competência e planos de despesa (M17).
- Fluxo de caixa projetado e conciliação bancária.
- Custo do dinheiro (antecipação de recebíveis da maquininha) (M17).
- Impostos calculados automaticamente (depende do regime tributário e da NFC-e, M10).
- Rateio de despesa entre lojas (M14).

## Conceitos
- **Regime de caixa:** o que entra no mês é o que foi recebido ou pago no mês. Venda no fiado só entra quando o cliente paga. Despesa só entra quando é paga.
- **Despesa paga:** saiu dinheiro. Entra no DRE na data do pagamento.
- **Conta a pagar:** despesa com vencimento que ainda não foi paga. Não entra no DRE.
- **Recorrente:** modelo que gera uma conta a pagar todo mês, no dia escolhido.

## O DRE

### Linhas
| Linha | De onde vem | Módulo |
|---|---|---|
| **Receita de vendas** | Pagamentos das vendas concluídas no mês, exceto a parte no fiado, mais os recebimentos de fiado no mês | M4 |
| (−) Devoluções | Valor devolvido no mês em crédito ou reembolso (o que só abateu fiado não entra, porque nunca foi receita) | M9 |
| **= Receita líquida** | | |
| (−) Custo das mercadorias vendidas (CMV) | Custo médio de cada item vendido no mês, menos o custo do que voltou lacrado | M4, M9 |
| **= Lucro bruto** | | |
| (−) Taxas da maquininha | Pagamentos do mês vezes a taxa de cada forma | M4 |
| (−) Comissões | Comissões pagas no mês | M6 |
| (−) Perdas | Perdas aprovadas no mês, ao custo (inclui itens devolvidos com defeito) | M3, M9 |
| (±) Diferença de estoque | Ajustes e contagens do mês, ao custo: falta soma, sobra abate | M3 |
| (−) Despesas, por categoria | Despesas pagas no mês, nas categorias que entram no DRE | M7 |
| **= Resultado do mês** | | |
| (−) Retirada do dono | Despesas pagas na categoria "Retirada do dono" | M7 |
| **= Resultado depois da retirada** | | |

### Indicadores no topo
- Receita líquida, lucro bruto, resultado e margem (resultado ÷ receita líquida).
- Número de vendas e ticket médio.
- Cada número com a variação contra o mês anterior.

### Regras
- O mês é o do calendário, no fuso da loja.
- Venda cancelada não entra em nenhuma linha.
- Crédito da loja usado numa venda entra como receita no mês do uso (no mês da devolução ele já tinha saído como devolução).
- O CMV usa o custo gravado em cada venda. Item sem custo entra com custo zero, e o DRE avisa quantos itens vendidos estavam sem custo.
- Clicar numa linha mostra o detalhe: as vendas, as despesas, as perdas ou os ajustes que formam o número.
- O DRE não fecha nem congela: se uma despesa antiga for lançada depois, o mês dela muda. O mês da despesa é a data do pagamento informada.

## Despesas

### Regras de negócio
- Dono e gerente lançam. Campos: categoria, descrição, valor, data do pagamento, forma de pagamento e observação. Comprovante em foto é opcional.
- Despesa paga em dinheiro da gaveta, com o caixa aberto, pode sair do caixa: com a opção "Saiu do caixa", o sistema registra a sangria junto, para o fechamento bater.
- Conta a pagar: mesmos campos, com vencimento no lugar da data de pagamento. A baixa informa a data e o valor pago (que pode ser diferente do previsto, como a conta de luz).
- Recorrente: categoria, descrição, valor previsto, dia do vencimento e se o valor é fixo. Ela gera a conta a pagar do mês quando alguém abre Despesas ou o painel no mês novo, sem rotina agendada, e só uma vez por mês. Pode ser pausada ou encerrada.
- Lançamento errado se corrige editando enquanto não está paga; paga, só com estorno (uma despesa negativa com motivo) ou cancelamento pelo dono.
- Categorias: a loja cria, renomeia e desativa. Categoria com despesas não é apagada.
- Pagamento de mercadoria ao fornecedor não é despesa do DRE, porque o custo já entra pelo CMV quando o produto é vendido. A categoria padrão "Fornecedores" vira "Compra de mercadoria", marcada como fora do DRE: o pagamento fica registrado sem pesar duas vezes.
- Salários e encargos são despesas comuns, nas categorias "Salários" e "Impostos e taxas". Folha de pagamento fica fora.

### Dados
- `despesas`: id, `tenant_id`, `loja_id`, categoria, descrição, valor previsto, valor pago, vencimento, data do pagamento, forma, estado (a pagar, paga, cancelada), recorrente de origem, sangria gerada, comprovante, observação, criada por, paga por, criada em.
- `despesas_recorrentes`: id, `tenant_id`, `loja_id`, categoria, descrição, valor previsto, dia do vencimento, valor fixo, ativa, último mês gerado.
- `categorias_despesa` (já existe, M1): ganha "entra no DRE" (sim ou não) e a ordem.
- Comprovante no Storage, bucket `despesas`, caminho `<tenant_id>/despesa/<id>/<arquivo>`.
- O DRE é calculado na hora por uma função do banco, a partir das tabelas dos outros módulos. Não há tabela de DRE.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Ver o DRE | Sim | Sim | Não |
| Lançar despesa e conta a pagar | Sim | Sim | Não |
| Dar baixa em conta a pagar | Sim | Sim | Não |
| Criar e editar recorrentes | Sim | Sim | Não |
| Cancelar despesa paga | Sim | Não | Não |
| Editar categorias | Sim | Sim | Não |

- O DRE e as despesas têm o botão "Baixar planilha", em CSV, para o contador.

## Telas
1. **DRE** (`/dre`): mês no topo, indicadores com a variação, a tabela de linhas com o mês anterior ao lado, e o detalhe ao clicar. Aviso de itens vendidos sem custo.
2. **Despesas** (`/despesas`): abas "A pagar" (com vencidas em destaque), "Pagas no mês" e "Recorrentes". Botões "Nova despesa" e "Nova recorrente". Baixa da conta a pagar na própria lista.
3. **Categorias:** dentro de Despesas, num diálogo.
4. **Início (M8):** o painel do dono vai mostrar as contas a pagar da semana.

## Estados de tela
- Carregamento: esqueleto nos números e na tabela.
- Mês sem movimento: "Nenhuma venda ou despesa neste mês".
- Itens sem custo: aviso com link para o estoque.
- Erro: mensagem e botão de tentar de novo.
- Sem permissão: caixa tentando abrir o DRE ou as despesas.

## Critérios de aceite
- [ ] Venda de R$ 100 em dinheiro e outra de R$ 50 no fiado: a receita do mês é R$ 100; quando o fiado for pago, os R$ 50 entram no mês do pagamento.
- [ ] Venda cancelada não aparece no DRE.
- [ ] Devolução para crédito abate a receita; o crédito usado depois volta como receita no mês do uso.
- [ ] O CMV é o custo gravado na venda, menos o custo do que voltou lacrado.
- [ ] Taxa de 2% no crédito: R$ 200 no crédito geram R$ 4 de taxa.
- [ ] Comissão paga, perda aprovada e diferença de estoque aparecem nas linhas certas, no mês certo.
- [ ] Conta a pagar não entra no DRE; paga, entra na data do pagamento.
- [ ] Recorrente gera a conta do mês uma única vez.
- [ ] Despesa paga com dinheiro da gaveta gera a sangria no caixa aberto.
- [ ] Caixa não lê o DRE nem as despesas, testado no banco com RLS.
- [ ] Usuário de um tenant não lê despesas nem o DRE de outro, testado no banco com RLS.

## Decisões
- [x] **Pagamento ao fornecedor:** fora do DRE. "Fornecedores" vira "Compra de mercadoria", registrada mas fora do resultado (02/12/2026).
- [x] **Retirada do dono:** linha separada, abaixo do resultado, com o resultado antes e depois da retirada (02/12/2026).
- [x] **Despesa paga com dinheiro da gaveta:** opção "Saiu do caixa", que registra a sangria junto (02/12/2026).
- [x] **Recorrentes:** a conta do mês nasce ao abrir Despesas ou o painel no mês novo, sem rotina agendada (02/12/2026).
- [x] **Comprovante:** foto opcional (02/12/2026).
- [x] **Salários e encargos:** despesa comum; folha de pagamento fora (02/12/2026).
- [x] **Exportar:** "Baixar planilha" em CSV no DRE e nas despesas (02/12/2026).
