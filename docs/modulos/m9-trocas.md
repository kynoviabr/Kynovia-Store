# M9: Trocas e devolução

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md`, do M3, do M4 e do M6.

Especificação de 02/12/2026, com as decisões fechadas no mesmo dia.

## Objetivo
Atender o cliente que volta com um produto, sem mexer em venda já fechada. A troca desfaz a parte devolvida da venda original e acerta estoque, caixa, comissão e DRE no dia em que acontece.

## Escopo do MVP
- Devolução de um ou mais itens de uma venda, total ou parcial.
- Troca: devolução e nova venda no mesmo atendimento, no PDV, com a diferença paga ou devolvida.
- Regra de produto lacrado: lacrado volta ao estoque; aberto só com defeito e com liberação.
- Prazo de troca configurável pela loja.
- Crédito do cliente (vale-troca), usado como forma de pagamento no PDV.
- Reembolso em dinheiro ou Pix só com liberação de dono ou gerente.
- Abatimento do fiado em aberto quando a venda foi fiado.

Fora do MVP:
- Troca com o fornecedor (devolver produto com defeito para a marca).
- Troca entre lojas (M14).
- Estorno automático no cartão (depende da maquininha integrada, B-02).
- NFC-e de devolução (M10).

## Conceitos
- **Devolução:** o cliente devolve itens de uma venda. O valor vira crédito na loja ou reembolso.
- **Troca:** devolução seguida de uma nova venda no mesmo atendimento. O valor devolvido entra como pagamento da nova venda.
- **Valor do item devolvido:** o que o cliente pagou de fato por ele: preço menos o desconto do item, menos a parte proporcional do desconto da venda.
- **Lacrado:** embalagem original intacta, com celofane. É o que permite revender.
- **Crédito do cliente:** saldo em reais na loja, ligado ao cadastro do cliente.

## Regras de negócio

### Aceitar a devolução
- A devolução parte de uma venda: pelo número, pelo recibo (inclusive o de troca) ou pelo cliente.
- Só itens da venda, até a quantidade vendida menos o que já foi devolvido.
- Kit volta inteiro, não por componente.
- Compra feita antes do sistema (sem venda registrada) não é devolvida pelo sistema no MVP. A loja trata à parte, com um ajuste de estoque se o produto voltar.
- Prazo: a loja define, em dias desde a venda (padrão 30). Fora do prazo, só com liberação.
- Estado do item, informado por quem atende:
  - **Lacrado:** aceito pelo caixa, dentro do prazo. Volta ao estoque do local que vende, com movimento de devolução e o custo da venda original.
  - **Aberto com defeito:** só com liberação de dono ou gerente. Não volta ao estoque: vira uma perda já aprovada, com o motivo "estragou" e a observação de quem atendeu, e entra no DRE como perda.
  - **Aberto sem defeito:** não é aceito. A tela explica a política da loja.
- A liberação usa o PIN de dono ou gerente do M4, sem trocar de login.

### Para onde vai o valor
- **Crédito do cliente:** é o padrão. Exige cliente cadastrado (a venda pode não ter cliente; o caixa cadastra na hora).
- **Reembolso:** dinheiro ou Pix, sai do caixa aberto. Só com liberação de dono ou gerente.
- **Venda paga no fiado:** o valor abate primeiro o fiado em aberto daquela venda. O que sobrar segue as opções acima.
- **Cartão:** sem estorno automático no MVP. O valor vira crédito ou o gerente faz o estorno na maquininha e registra como reembolso.

### Troca no PDV
- O PDV ganha o botão "Troca". Depois de registrar a devolução, a tela volta para a venda nova com o valor devolvido como pagamento "Crédito da loja".
- Se a venda nova custar mais, o cliente paga a diferença em qualquer forma.
- Se custar menos, a sobra vira crédito do cliente. Devolver em dinheiro só com liberação.
- A venda nova é uma venda comum (M4): baixa estoque, tem vendedor e comissão.

### Efeitos
- **Estoque:** item lacrado volta com movimento "devolução". Item com defeito vira perda.
- **Caixa:** só o reembolso em dinheiro ou Pix mexe no caixa aberto. Crédito não mexe.
- **Comissão (M6):** a comissão do item devolvido é descontada do vendedor da venda original, no mês da devolução, pelo percentual gravado na venda.
- **DRE (M7):** a devolução abate a receita no mês em que acontece, e o custo volta junto quando o item retorna ao estoque. O crédito do cliente não é receita nem despesa até ser usado.
- A venda original não muda. Ela mostra as devoluções feitas e o quanto ainda pode ser devolvido.

### Crédito do cliente
- O saldo aparece na busca de cliente do PDV e na tela do cliente.
- No PDV, "Crédito da loja" é uma forma de pagamento que só aparece quando a venda tem cliente com saldo. Não gera troco.
- Todo crédito e uso fica no extrato do cliente.
- O crédito não tem validade no MVP.

## Dados
- `lojas`: ganha prazo de troca em dias.
- `devolucoes`: id, `tenant_id`, `loja_id`, venda original, cliente, caixa, valor total, valor em crédito, valor reembolsado, forma do reembolso, valor abatido do fiado, liberada por, registrada por, registrada em, observação.
- `devolucoes_itens`: devolução, item da venda, quantidade, estado (lacrado, defeito), valor, custo, perda gerada.
- `creditos_clientes`: id, cliente, valor (positivo entra, negativo sai), origem (devolução, venda, ajuste), referência, quem, quando. O saldo é a soma.
- `formas_pagamento`: a loja ganha a forma "Crédito da loja" (tipo `credito_loja`), criada na migração e no provisionamento.
- Escrita só por funções do banco, como no M3 e no M4.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Devolução de item lacrado, no prazo, para crédito | Sim | Sim | Sim |
| Aceitar item aberto com defeito | Sim | Sim | Com PIN |
| Aceitar fora do prazo | Sim | Sim | Com PIN |
| Reembolso em dinheiro ou Pix | Sim | Sim | Com PIN |
| Usar crédito do cliente no PDV | Sim | Sim | Sim |
| Ajustar crédito do cliente à mão | Sim | Não | Não |
| Configurar o prazo de troca | Sim | Não | Não |

## Telas
1. **PDV > Troca:** buscar a venda (número, código do recibo ou cliente), marcar itens e quantidades, escolher o estado de cada um, ver o valor e escolher "Trocar por outro produto" ou "Só devolver".
2. **Só devolver:** escolher crédito ou reembolso, com o PIN quando precisar. Imprime o comprovante de devolução.
3. **Venda (M4):** seção "Devoluções" com o que voltou, quando, por quem e para onde foi o valor. Botão "Devolver itens" para dono e gerente.
4. **Cliente:** saldo de crédito e extrato.
5. **Configuração do PDV:** prazo de troca em dias.

## Estados de tela
- Venda não encontrada: mensagem com dicas de busca (número, cliente).
- Item já devolvido: aparece desabilitado, com a quantidade que já voltou.
- Fora do prazo: aviso com os dias passados, pedindo o PIN.
- Sem caixa aberto: "Abra o caixa para fazer a troca".
- Erro ao gravar: a troca continua na tela para tentar de novo, sem duplicar.

## Critérios de aceite
- [ ] Devolver 1 de 2 itens de uma venda com 10% de desconto devolve o valor pago por aquele item, já com o desconto proporcional.
- [ ] Item lacrado volta ao estoque com o custo da venda original.
- [ ] Item aberto com defeito não volta ao estoque e vira perda aprovada.
- [ ] Caixa não aceita item aberto, fora do prazo, nem reembolsa em dinheiro sem PIN, testado no banco.
- [ ] Não dá para devolver mais do que foi vendido, somando devoluções anteriores.
- [ ] Troca por produto mais caro cobra só a diferença; por mais barato, a sobra vira crédito.
- [ ] Crédito usado no PDV baixa o saldo do cliente e não gera troco.
- [ ] Devolução desconta a comissão do vendedor original no mês da devolução.
- [ ] Venda fiado devolvida abate o fiado em aberto.
- [ ] Reenvio da mesma devolução não duplica.
- [ ] Usuário de um tenant não lê devoluções nem créditos de outro, testado no banco com RLS.

## Decisões
- [x] **Prazo de troca:** 30 dias desde a venda, configurável pelo dono. Fora do prazo, só com PIN (02/12/2026).
- [x] **Destino do valor:** crédito na loja por padrão. Reembolso em dinheiro ou Pix só com PIN (02/12/2026).
- [x] **Produto aberto:** aceito só com defeito e com PIN, e vira perda. Aberto sem defeito não é aceito (02/12/2026).
- [x] **Compra sem venda no sistema:** não é devolvida pelo sistema no MVP (02/12/2026).
- [x] **Validade do crédito:** sem validade no MVP (02/12/2026).
- [x] **Kit:** volta inteiro (02/12/2026).
- [x] **Comprovante:** comprovante de devolução impresso em 80 mm (02/12/2026).
