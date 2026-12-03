# M4: Controle de fiado

Versão: MVP, lançamento em 12/12/2026. Complementa o M4 (PDV), que já grava o fiado na venda e o recebimento no caixa. Depende também do M5 (WhatsApp manual), do M8 (Início) e do M9 (devolução que abate fiado).

Decisões fechadas em 03/12/2026 (lista no fim).

## Objetivo
O dono saber, numa tela só, quanto a loja tem a receber, quem está atrasado e há quanto tempo, e cobrar ou receber dali mesmo, sem abrir a ficha de cada cliente.

## O que já existe
- **Clientes › "Só com fiado":** lista quem deve, com o valor em aberto e o aviso de vencido.
- **Ficha do cliente:** cada fiado, com vencimento, valor recebido e o botão "Receber", que lança no caixa aberto. O recebimento pode ser parcial.
- **Início:** aviso de fiados vencidos, com o total.
- **Devolução (M9):** o valor devolvido abate primeiro o fiado daquela venda.
- **Liberação:** cliente com fiado vencido só compra fiado de novo com o PIN de dono ou gerente.

## Escopo do MVP
- Tela **Fiado** com totais, filtros e a lista de todas as contas em aberto, uma linha por fiado.
- Atraso em dias e faixas de atraso.
- Receber pela lista, com o mesmo diálogo da ficha do cliente.
- Receber tudo de um cliente de uma vez, abatendo do fiado mais antigo para o mais novo.
- Cobrar pelo WhatsApp com mensagem pronta, registrando quando foi a última cobrança.
- Mudar o vencimento (renegociar), com motivo.
- Dar baixa em fiado que não será pago (perdão), com motivo.
- Histórico de recebimentos do período.
- Baixar a lista em planilha.

Fora do MVP:
- Lembrete automático antes e depois do vencimento. Passa pela Aura, nunca direto pela Zernio (M13/M16).
- Juros, multa e parcelamento do fiado (crediário, M16).
- Limite de fiado por cliente.
- Boleto e Pix cobrança com baixa automática.

## Conceitos
- **Em aberto:** valor do fiado menos o que já foi recebido. Fiado cancelado ou perdoado não conta.
- **Vencido:** em aberto e com vencimento antes de hoje (horário de São Paulo).
- **Dias de atraso:** hoje menos o vencimento. Zero ou negativo é "a vencer".
- **Faixas de atraso:** a vencer, 1 a 30 dias, 31 a 60, 61 a 90 e mais de 90.
- **Perdão:** o dono decide que aquele valor não será cobrado. O fiado sai do "a receber", mas continua no histórico.

## Regras de negócio

### Totais no topo
| Número | Conta |
|---|---|
| A receber | Soma do valor em aberto de todos os fiados em aberto |
| Vencido | Parte do "a receber" com vencimento antes de hoje, com o número de clientes |
| Vence em 7 dias | Em aberto, com vencimento de hoje até daqui a 7 dias |
| Recebido no mês | Soma dos recebimentos de fiado no mês |

Abaixo dos totais, uma barra única dividida pelas faixas de atraso, com o valor de cada faixa.

### Lista
- Uma linha por fiado em aberto: cliente, telefone, venda (com link), data da venda, vencimento, valor, recebido, em aberto, dias de atraso e última cobrança.
- Ordem padrão: mais atrasado primeiro. Também ordena por valor em aberto e por cliente.
- Filtros numa linha só, acima da lista: situação (todos, vencidos, vencem em 7 dias, a vencer), faixa de atraso, período da venda e busca por nome ou telefone.
- Agrupar por cliente: uma linha por cliente com o total em aberto, o fiado mais antigo e os fiados abertos dentro dela.
- Os filtros ficam no endereço da página, para o dono poder voltar à mesma visão.

### Receber
- "Receber" em cada linha abre o diálogo que já existe na ficha do cliente: forma de pagamento, valor (pode ser parcial) e troco no dinheiro.
- "Receber tudo" na linha do cliente: o valor informado abate do fiado mais antigo para o mais novo. O que não fechar um fiado fica como recebimento parcial nele.
- Recebimento exige caixa aberto, como hoje. Sem caixa aberto: "Abra o caixa para receber", com o link para o Caixa.
- O recebimento entra no caixa aberto e no DRE do mês em que foi recebido (regime de caixa, M7).

### Cobrar pelo WhatsApp
- Botão "Cobrar" abre o WhatsApp do caixa com a mensagem pronta, como no recibo do M5:
  "Olá, Maria! Aqui é da <loja>. Consta um valor de R$ 150,00 da compra de 10/11/2026, com vencimento em 25/11/2026. Podemos combinar o pagamento?"
- Para fiado ainda a vencer, a mensagem é de lembrete: "… vence em 25/12/2026."
- Com vários fiados do mesmo cliente, a mensagem traz o total e a lista de compras.
- O sistema não sabe se a mensagem foi enviada. Grava só que o botão foi usado, por quem e quando, e a lista mostra "Cobrado em dd/MM/yyyy".
- Sem telefone válido, o botão fica desligado com "Cliente sem celular".

### Mudar o vencimento
- Dono e gerente mudam o vencimento de um fiado em aberto, com motivo obrigatório.
- A nova data não pode ser no passado.
- A mudança fica no histórico do fiado: data antiga, data nova, motivo, quem e quando.
- Um fiado que deixa de estar vencido libera o cliente para comprar fiado de novo sem PIN.

### Dar baixa (perdão)
- Só o dono dá baixa, com motivo obrigatório e confirmação.
- O fiado passa para o estado "perdoado", e o valor em aberto deixa de contar no "a receber".
- Não mexe no caixa nem na receita do DRE, porque o fiado só vira receita quando é recebido. O valor perdoado aparece numa linha informativa do DRE, "Fiado perdoado no mês", fora do resultado.
- A comissão da venda continua como está; o dono ajusta no fechamento, como diz o M6.
- Não se desfaz. Se o cliente pagar depois, o valor entra como recebimento avulso no caixa (suprimento com motivo).

### Histórico de recebimentos
- Aba "Recebidos" com os recebimentos do período: data, cliente, venda, forma, valor e quem recebeu.
- Período padrão: mês atual.

### Planilha
- "Baixar planilha" gera um CSV da lista com os filtros aplicados, no mesmo formato das outras planilhas do sistema (separador `;`, datas `dd/MM/yyyy`, valores com vírgula).

## Dados
- `fiados`: o estado ganha "perdoado". Ganha também `perdoado_em`, `perdoado_por` e `motivo_perdao`.
- `fiados_vencimentos`: id, `tenant_id`, `loja_id`, fiado, vencimento antigo, vencimento novo, motivo, quem, quando.
- `fiados_cobrancas`: id, `tenant_id`, `loja_id`, cliente, fiados cobrados, quem, quando. Sem o texto da mensagem.
- Funções do banco, todas `security definer` com papel conferido:
  - `fiados_resumo()`: os totais do topo e o valor por faixa de atraso.
  - `receber_fiados_cliente(cliente, forma, valor)`: o "Receber tudo", em uma transação, do mais antigo para o mais novo.
  - `mudar_vencimento_fiado(fiado, data, motivo)`.
  - `perdoar_fiado(fiado, motivo)`.
  - `registrar_cobranca_fiado(cliente, fiados)`.
- A lista lê `fiados` com RLS, como a ficha do cliente já faz.
- As regras que hoje olham `estado = 'aberto'` (liberação por PIN, Início, painel) continuam certas, porque o perdoado sai do aberto.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Ver a tela Fiado e a lista | Sim | Sim | Sim |
| Ver os totais, as faixas e os recebidos | Sim | Sim | Não |
| Receber e receber tudo | Sim | Sim | Sim |
| Cobrar pelo WhatsApp | Sim | Sim | Sim |
| Mudar o vencimento | Sim | Sim | Não |
| Dar baixa (perdão) | Sim | Não | Não |
| Baixar a planilha | Sim | Sim | Não |

## Telas
1. **Fiado** (`/fiado`): totais, barra por faixa, filtros, lista e as abas "Em aberto" e "Recebidos".
2. **Diálogos:** receber, receber tudo, mudar vencimento e dar baixa.
3. **Ficha do cliente:** passa a mostrar o histórico de vencimentos e cobranças de cada fiado.
4. **Início:** o aviso de fiados vencidos passa a levar para `/fiado?situacao=vencidos`.

## Estados de tela
- Carregando: esqueleto dos totais e da lista.
- Vazio: "Nenhum fiado em aberto." Com filtro: "Nenhum fiado com esses filtros", com "Limpar filtros".
- Caixa fechado ao receber: aviso com o link para abrir o caixa.
- Erro: mensagem e "Tentar de novo".
- Sem permissão: caixa abrindo a aba "Recebidos" ou mudando vencimento.
- Envio em andamento: botões com "Recebendo…" ou "Salvando…", sem envio duplo.

## Critérios de aceite
- [ ] Os totais batem com a soma dos fiados em aberto, testado no banco.
- [ ] Um fiado vencido há 45 dias aparece na faixa de 31 a 60 dias e no topo da lista.
- [ ] "Receber tudo" de R$ 120 com dois fiados de R$ 100 quita o mais antigo e deixa R$ 20 recebidos no outro.
- [ ] Receber sem caixa aberto é recusado com a mensagem certa.
- [ ] Mudar o vencimento para o futuro tira o fiado de "vencido" e libera o cliente para comprar fiado sem PIN.
- [ ] O gerente não consegue dar baixa, testado no banco.
- [ ] Fiado perdoado sai do "a receber", não entra na receita e aparece em "Fiado perdoado no mês".
- [ ] O botão "Cobrar" abre o WhatsApp do cliente com a mensagem pronta e grava a cobrança.
- [ ] A planilha traz as mesmas linhas da tela com os filtros aplicados.
- [ ] Usuário de um tenant não lê fiados, cobranças nem vencimentos de outro, testado no banco com RLS.

## Decisões fechadas (03/12/2026)
1. **Onde fica a tela.** Item "Fiado" no menu, logo abaixo de Clientes, com o número de vencidos ao lado. O filtro "Só com fiado" em Clientes continua.
2. **O caixa vê a tela.** Sim: a lista e os botões "Receber" e "Cobrar", sem os totais, as faixas, a aba "Recebidos" e a planilha.
3. **Faixas de atraso.** A vencer, 1–30, 31–60, 61–90 e mais de 90 dias.
4. **Receber tudo.** Sim, do fiado mais antigo para o mais novo.
5. **Cobrança pelo WhatsApp.** Fica gravado só quem cobrou e quando, para a lista mostrar "Cobrado em".
6. **Mudar o vencimento.** Dono e gerente, com motivo e histórico.
7. **Dar baixa (perdão).** Só o dono, com motivo, sem desfazer, e uma linha informativa no DRE fora do resultado.
8. **Planilha.** CSV no formato das outras planilhas do sistema.
