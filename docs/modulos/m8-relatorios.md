# M8: Relatórios de venda e estoque

Versão: MVP+, antes ou logo depois do lançamento de 12/12/2026. Amplia os relatórios do M8 (`docs/modulos/m8-painel-compras.md`), que hoje têm Ranking, Margem, Parados e Reposição, com CSV.

Decisões fechadas em 03/12/2026 (lista no fim).

## Objetivo
O dono e o gerente responderem, com gráfico e lista, as perguntas de compra e de venda da loja: o que vende, o que não sai, onde está o lucro, o que é comprado junto, quanto dinheiro está parado no estoque, o que gira e o que precisa comprar. E levar a resposta para fora do sistema em Excel ou PDF.

## Escopo
Tela **Relatórios** com dois grupos e um relatório por aba:

**Vendas**
1. Mais vendidos
2. Menos vendidos
3. Sem saída
4. Maior margem
5. Maior markup
6. Comprados juntos

**Estoque**
7. Valor em estoque
8. Maior giro
9. Menor giro
10. Recompra (substitui a Reposição atual)

Cada relatório tem:
- Números do topo (2 a 4 cartões).
- Um gráfico.
- A lista completa, ordenável pelas colunas.
- Filtros numa linha só, acima de tudo, guardados no endereço da página.
- **Exportar:** Excel (.xlsx) e PDF, com os filtros aplicados.

Fora deste escopo:
- Relatórios por vendedor e comissão (continuam em Comissões, M6).
- Previsão de demanda por sazonalidade.
- Valor em estoque em data passada (o MVP mostra o de hoje).
- Envio automático de relatório por e-mail.

## Conceitos
- **Período:** hoje, 7 dias, 30 dias, 90 dias, mês atual, mês anterior ou datas escolhidas. Datas no fuso de São Paulo.
- **Vendido:** itens de vendas concluídas no período, sem as canceladas, menos as unidades devolvidas (M9). O valor é o preço pago, já com os descontos.
- **Lucro bruto:** valor vendido menos o custo gravado na venda.
- **Margem:** lucro bruto ÷ valor vendido. **Markup:** lucro bruto ÷ custo. Custo de R$ 40 vendido a R$ 100 dá margem de 60% e markup de 150%. A tela explica os dois.
- **Sem custo:** item vendido sem custo cadastrado. Fica marcado e fora das contas de margem e markup.
- **Valor em estoque:** saldo de hoje vezes o custo médio (M3), e também vezes o preço de venda.
- **Giro:** custo do que foi vendido no período ÷ valor médio do estoque ao custo no período. Giro 2 em 30 dias quer dizer que o estoque "se renovou" duas vezes no mês.
- **Cobertura:** quantos dias o saldo de hoje dura na média de venda do período. Saldo 20 e venda média de 2 por dia dão 10 dias.
- **Curva ABC:** produtos ordenados pelo valor vendido. A são os que somam os primeiros 80% do faturamento, B os 15% seguintes e C o resto.

## Relatórios

### Vendas

**1. Mais vendidos**
- **Números:** valor vendido, unidades, ticket médio e número de produtos vendidos.
- **Gráfico:** barras horizontais com os 10 primeiros, por valor ou por quantidade, e a comparação com o período anterior.
- **Lista:** produto, quantidade, valor, participação no total, classe ABC, devolvidas e variação contra o período anterior.

**2. Menos vendidos**
- Os que venderam pouco no período (pelo menos 1 unidade), do menor para o maior.
- **Gráfico:** barras com os 10 últimos.
- **Lista:** produto, quantidade, valor, saldo de hoje e dias de cobertura.

**3. Sem saída**
- Com saldo e nenhuma venda no período. Substitui a aba Parados, com a mesma regra: só entra o que já tinha estoque antes do período.
- **Números:** produtos sem saída, unidades e valor parado ao custo.
- **Gráfico:** valor parado por tempo sem venda (30, 60, 90 e mais de 90 dias).
- **Lista:** produto, saldo, valor ao custo, última venda (ou "nunca vendeu") e última entrada.

**4. Maior margem e 5. Maior markup**
- O mesmo relatório em duas ordens: por margem (%) ou por markup (%). Um seletor inverte a ordem para ver os de menor margem.
- **Números:** lucro bruto, margem média e markup médio do período, ponderados pelo valor vendido.
- **Gráfico:** barras com os 10 primeiros pela métrica escolhida, com o lucro em reais ao lado.
- **Lista:** produto, quantidade, valor vendido, custo, lucro, margem e markup.
- Produtos com venda sem custo vão numa lista à parte, com link para cadastrar o custo.

**6. Comprados juntos**
- Pares de produtos que aparecem na mesma venda no período.
- **Números:** vendas com mais de um produto e a média de produtos por venda.
- **Gráfico:** barras com os 10 pares mais frequentes.
- **Lista:** produto A, produto B, vendas juntas e "quem leva A também leva B" (% das vendas de A que tiveram B), e o mesmo de B para A.
- Só entram pares com pelo menos 2 vendas juntas. Filtro opcional por um produto: "o que sai junto com este".
- Uso: montar kit, combo e sugestão no balcão.

### Estoque

**7. Valor em estoque**
- Foto de hoje.
- **Números:** valor ao custo, valor a preço de venda, lucro potencial (venda − custo) e unidades.
- **Gráfico:** barras com o valor ao custo por marca ou por tipo (o usuário escolhe), e por local (loja e depósito).
- **Lista:** produto, local, saldo, custo médio, valor ao custo, preço, valor a preço de venda e participação no total.
- Saldo negativo aparece marcado e fica fora do total.
- Produto sem custo fica marcado, com o valor ao custo "—".

**8. Maior giro e 9. Menor giro**
- O mesmo relatório em duas ordens.
- **Números:** giro da loja no período e cobertura média em dias.
- **Gráfico:** barras com os 10 de maior (ou menor) giro.
- **Lista:** produto, vendido no período, estoque médio, saldo de hoje, giro e cobertura em dias.
- O menor giro mostra só quem tem saldo. Sem venda no período, o produto vai para "Sem saída".

**10. Recompra**
- Evolui a Reposição atual, com a mesma conta e mais a escolha da cobertura.
- **Cobertura desejada:** 15, 30, 45 ou 60 dias. **Base de venda:** média dos últimos 30, 60 ou 90 dias.
- **Sugestão:** o que cobre a cobertura e ainda deixa o mínimo, menos o saldo de todos os locais. Se o depósito tem saldo, sugere transferir antes de comprar.
- **Números:** produtos para comprar, unidades e valor estimado da compra (ao último custo).
- **Gráfico:** valor estimado da compra por fornecedor.
- **Lista agrupada por fornecedor:** produto, saldo na loja e nos outros locais, mínimo, venda média por dia, cobertura atual, sugerido para transferir, sugerido para comprar, último custo e valor.
- A quantidade pode ser mudada na tela antes de exportar.
- "Copiar texto" para o WhatsApp do fornecedor continua.
- O endereço `/estoque/reposicao` passa a abrir este relatório.

## Gráficos
- Um gráfico por relatório, acima da lista, com os 10 primeiros. A lista traz todos.
- Barras horizontais, porque os nomes dos produtos são longos. Nada de pizza nem 3D.
- Cores dos tokens do design, uma cor para a série principal e uma neutra para a comparação. A legenda aparece quando há mais de uma série.
- Rótulo de valor na ponta de cada barra. Ao passar o mouse ou tocar, aparece o detalhe.
- Em tela estreita, o gráfico vem primeiro e a lista rola para o lado.
- Tabela equivalente para leitor de tela, sem depender de cor.

## Exportar
- **Excel (.xlsx):**
  - uma planilha com cabeçalho (loja, relatório, período, filtros e data da geração) e a lista completa;
  - números como número e não como texto, moeda e porcentagem formatadas, e datas em dd/MM/yyyy;
  - a Recompra sai com uma aba por fornecedor.
- **PDF (A4):**
  - cabeçalho da loja, relatório, período e filtros, os números do topo, o gráfico e a lista;
  - quebra de página que não corta linha e repete o cabeçalho da tabela;
  - rodapé com página e data da geração.
- O CSV atual sai, substituído pelo Excel.

## Dados
- Nenhuma tabela nova. Tudo é calculado na hora por funções do banco, com o papel conferido.
- Funções novas: `relatorio_vendas(inicio, fim, filtros)` para Mais e Menos vendidos, Margem e Markup, com o período anterior para comparação; `relatorio_sem_saida(dias, filtros)`; `relatorio_comprados_juntos(inicio, fim, produto)`; `relatorio_valor_estoque(filtros)`; `relatorio_giro(inicio, fim, filtros)`; e `sugestao_recompra(cobertura, base, filtros)`, que substitui `sugestao_reposicao`.
- O estoque médio do giro vem do saldo no início do período (refeito a partir dos movimentos do M3) e do saldo no fim, ao custo médio.
- Filtros comuns: marca, tipo, gênero, fornecedor e local (só nos de estoque).
- Índices, se as consultas pedirem: movimentos por loja, variação e data.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Ver relatórios de venda | Sim | Sim | Não |
| Ver margem, markup, custo e valor em estoque | Sim | Sim | Não |
| Ver e exportar a recompra | Sim | Sim | Não |
| Exportar Excel e PDF | Sim | Sim | Não |

## Telas
1. **Relatórios** (`/relatorios`): grupos Vendas e Estoque, uma aba por relatório, filtros, números, gráfico, lista e "Exportar".
2. **Estoque › Reposição** passa a levar para Relatórios › Recompra.

## Estados de tela
- Carregando: esqueleto nos números, no gráfico e na lista.
- Vazio: "Nenhuma venda neste período", "Nenhum produto sem saída", "Nada para comprar" etc., com o período no texto.
- Erro: mensagem e "Tentar de novo".
- Sem permissão: caixa abrindo Relatórios.
- Exportando: botão com "Gerando…", sem clique duplo; erro ao gerar com "Tentar de novo".

## Critérios de aceite
- [ ] Mais vendidos: os números batem com as vendas do período, sem canceladas e menos as devolvidas, testado no banco.
- [ ] Classe ABC: o produto que leva o acumulado além de 80% é o primeiro da classe B.
- [ ] Menos vendidos não traz produto sem venda; Sem saída traz só os sem venda com saldo anterior ao período.
- [ ] Margem e markup de um item com custo R$ 40 vendido a R$ 100 dão 60% e 150%; item sem custo fica fora da média.
- [ ] Comprados juntos: duas vendas com A e B e uma só com A dão "quem leva A leva B" = 67%.
- [ ] Valor em estoque: saldo 10 a custo médio R$ 30 soma R$ 300 ao custo; saldo negativo fica fora do total.
- [ ] Giro e cobertura batem com a conta da definição num caso de teste.
- [ ] Recompra com cobertura de 45 dias sugere mais que com 30, e sugere transferir quando o depósito tem saldo.
- [ ] O Excel abre no Excel e no Google Planilhas com números somáveis; o PDF sai em A4 com gráfico e lista completa.
- [ ] Caixa não abre Relatórios nem chama as funções, testado no banco.
- [ ] Usuário de um tenant não vê dados de outro, testado no banco.

## Decisões fechadas (03/12/2026)
1. **"Menos vendidos" e "Sem saída".** Dois relatórios: "Menos vendidos" mostra quem vendeu pouco (pelo menos 1 unidade); "Sem saída" mostra quem tem saldo e não vendeu nada, e substitui a aba Parados.
2. **Nível da lista.** Por produto, com cada tamanho abrindo dentro da linha. Na Recompra e no Valor em estoque, por tamanho.
3. **Margem e markup.** Um relatório só, com as duas ordens; as abas "Maior margem" e "Maior markup" apontam para ele.
4. **Giro.** Pelo custo (custo vendido ÷ estoque médio ao custo), mais a cobertura em dias.
5. **Comprados juntos.** Por produto, com no mínimo 2 vendas juntas, período padrão de 90 dias e kit contando como um produto.
6. **Gráficos.** Componentes próprios em SVG, sem biblioteca nova, nas cores do sistema.
7. **Excel.** Arquivo .xlsx com a biblioteca `write-excel-file`, gerado no navegador. O CSV sai.
8. **PDF.** Página de impressão em A4 e o botão "PDF", que abre "Salvar como PDF" do navegador, como no recibo digital.
9. **Comparação com o período anterior.** Sim, em Mais vendidos e em Margem, com a variação em %.
10. **Curva ABC.** Sim, como coluna em Mais vendidos e como filtro ("só classe A").
11. **Recompra.** Cobertura padrão de 30 dias e base de 60 dias de venda; quantidade editável na tela; Excel com uma aba por fornecedor.
12. **Ordem de entrega.** Primeiro Vendas (1 a 6) com Excel e PDF; depois Estoque (7 a 10).
