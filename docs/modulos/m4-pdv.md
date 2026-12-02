# M4: PDV

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md`, do M1, do M2 e do M3.

Especificação de 02/12/2026, com as decisões fechadas no mesmo dia.

## Objetivo
Vender rápido no balcão: bipar, receber e entregar o recibo em menos de um minuto, com o estoque e o caixa certos no fim do dia. Tudo o que a venda grava alimenta o recibo (M5), a comissão (M6), o DRE (M7), o painel (M8) e as trocas (M9).

## Escopo do MVP
- Abertura e fechamento de caixa, com fundo de troco, sangria, suprimento e conferência do dinheiro.
- Venda pelo leitor de código de barras, pelo código interno ou pelo nome.
- Desconto por item ou na venda, com limite por papel e liberação do gerente acima dele.
- Vendedor da venda, para a comissão.
- Cliente opcional, obrigatório só no fiado.
- Pagamento em uma ou várias formas: dinheiro com troco, Pix, débito, crédito com parcelas, fiado.
- Kits: produto montado com outras variações e preço próprio.
- Item de presente: embalagem e recibo de troca sem valores.
- Baixa do estoque no local que vende, com aviso quando faltar saldo.
- Lista de vendas, detalhe e cancelamento com motivo.
- Fiado: contas em aberto por cliente e recebimento no caixa.

Fora do MVP:
- NFC-e (M10). A venda já guarda o CPF do cliente para a nota futura.
- Pix dinâmico e integração com a maquininha (B-02). O caixa confirma o pagamento na tela.
- Venda em espera (pausar uma venda e atender outro cliente).
- Operação sem internet. O celular serve de reserva, como diz o design do sistema.
- Crediário com juros, pontos e fidelidade (M16).
- Troca e devolução (M9), que usam a venda gravada aqui.

## Conceitos
- **Caixa (sessão):** o período entre a abertura e o fechamento de um caixa, com o dinheiro que entrou e saiu. No MVP há um caixa por loja, como na loja piloto.
- **Venda:** itens, descontos, pagamentos, vendedor e cliente. Recebe um número sequencial por loja (ex.: venda 000123).
- **Kit:** um item vendido com preço próprio e formado por outras variações (ex.: perfume 50 ml + hidratante 200 ml). O estoque baixa dos componentes.
- **Fiado:** venda paga depois. Gera uma conta a receber do cliente.

## Caixa

### Regras de negócio
- Sem caixa aberto não há venda. O PDV pede a abertura.
- Abertura: valor do fundo de troco em dinheiro e quem abriu.
- Sangria (retirada de dinheiro) e suprimento (reforço de troco), com valor e motivo.
- Fechamento:
  - o sistema mostra o esperado por forma de pagamento;
  - quem fecha informa o dinheiro contado;
  - o sistema guarda a diferença (sobra ou falta) e quem fechou.
- O fechamento não depende das outras formas baterem: Pix, débito e crédito ficam para a conferência com a maquininha no M7.
- Caixa fechado não reabre. Venda esquecida entra no caixa seguinte, com a data real.
- Qualquer papel abre e fecha o caixa. Só dono e gerente veem a diferença de caixas anteriores.

### Dados
- `caixas`: id, `tenant_id`, `loja_id`, aberto por, aberto em, fundo de troco, fechado por, fechado em, dinheiro contado, dinheiro esperado, diferença, estado (aberto, fechado).
- `caixa_movimentos`: id, caixa, tipo (sangria, suprimento), valor, motivo, quem, quando.

## Venda

### Regras de negócio
- **Itens:**
  - O item entra pelo leitor, pelo código interno ou pela busca por nome (o mesmo seletor do M3). Ler de novo soma 1.
  - O preço vem do cadastro (M2) e não é editável na venda. A mudança de preço é feita por desconto.
  - Variação inativa não entra na venda.
- **Estoque:**
  - A venda baixa do local que vende (M3), com movimento do tipo "venda" e o custo médio do momento.
  - Sem saldo, o PDV avisa ("Saldo 0 na Loja; há 3 no Depósito") e deixa vender. O saldo fica negativo e aparece em destaque no estoque, como decidido no M3.
- **Desconto:**
  - Por item ou na venda, em R$ ou em %.
  - O caixa dá até o limite da loja (10% por padrão). Acima dele, dono ou gerente libera na hora com o PIN.
  - O desconto liberado guarda quem liberou.
- **Vendedor:** por padrão, quem está no caixa. Pode ser trocado por outro membro da equipe, para a comissão (M6).
- **Cliente:**
  - Opcional, mas obrigatório no fiado.
  - Busca por nome, telefone ou CPF. Cadastro rápido na própria tela: nome, telefone e, se quiser, e-mail e CPF.
  - O consentimento de receber recibo por e-mail fica registrado na venda.
- **Pagamento:**
  - Uma ou várias formas até completar o total. Formas: dinheiro, Pix, débito, crédito e fiado, conforme as ativas na loja (M1).
  - Dinheiro calcula o troco.
  - Crédito informa o número de parcelas.
  - O troco só sai do dinheiro.
- **Finalização:**
  - A venda é gravada de uma vez: itens, pagamentos, baixa de estoque e conta do fiado, tudo ou nada.
  - O envio repetido não duplica: o id da venda nasce na tela.
- **Conclusão:** a tela mostra o número da venda, o troco e as ações de recibo (M5): imprimir, e-mail e WhatsApp.
- **Venda gravada:** não se edita. Um erro se corrige com cancelamento ou com troca (M9).

### Cancelamento
- Só dono e gerente cancelam, no mesmo dia da venda e com motivo. Depois disso, só por troca ou devolução (M9).
- O cancelamento devolve o estoque (movimento "devolução") e estorna os pagamentos no caixa.
- Se o dinheiro já saiu do caixa, quem cancela informa a devolução ao cliente.
- O fiado da venda é cancelado junto, se ainda não foi recebido.
- Venda cancelada continua na lista, marcada, com quem cancelou e o motivo.

### Dados
- `clientes`: id, `tenant_id`, `loja_id`, nome, telefone, e-mail, CPF, aceita e-mail, criado em. Telefone e CPF únicos no tenant quando informados.
- `vendas`: id, `tenant_id`, `loja_id`, número, caixa, cliente, vendedor, registrada por, local do estoque, subtotal, desconto, total, troco, estado (concluída, cancelada), aceita e-mail, CPF na nota, criada em, cancelada por, cancelada em, motivo do cancelamento.
- `vendas_itens`: id, venda, variação ou kit, descrição, quantidade, preço unitário, desconto, total, custo unitário, presente, vendedor.
- `vendas_pagamentos`: id, venda, forma de pagamento, tipo, valor, parcelas, troco.
- `descontos_liberados`: venda, item, valor, quem liberou, quando.
- `fiados`: id, cliente, venda, valor, vencimento, estado (aberto, recebido, cancelado).
- `fiados_recebimentos`: id, fiado, caixa, forma de pagamento, valor, quem, quando.
- Escrita só por funções do banco, como no M3. A finalização trava o estoque das variações vendidas.

## Kits
- Cadastrados em Produtos (M2) como um produto do tipo "kit". Têm nome, preço, EAN ou código, foto e a lista de componentes: variação e quantidade.
- O kit não tem saldo próprio. A disponibilidade é a do componente que tem menos unidades.
- Na venda, o kit aparece como uma linha, e o estoque baixa de cada componente.
- O custo do kit é a soma do custo dos componentes no momento da venda.
- Combos entram como kits no MVP.

## Item de presente
- A embalagem de presente é um produto comum do catálogo (tipo "outro", com estoque), com preço zero ou não.
- Cada item da venda pode ser marcado como presente. O recibo de troca sai sem valores, só com produto e número da venda, para a troca no M9.

## Fiado
- A forma "Fiado" vem desligada na loja (M1). O dono liga quando quiser.
- Fiado exige cliente cadastrado com telefone. O vencimento padrão é de 30 dias, editável na venda.
- O recebimento é feito no caixa aberto, em qualquer forma de pagamento. Pode ser parcial.
- A tela de clientes mostra o fiado em aberto, o vencido e o histórico.
- Sem limite de fiado no MVP. Cliente com fiado vencido só compra fiado de novo com a liberação de dono ou gerente.

## DRE e comissão (o que a venda entrega para o M6 e o M7)
- Receita: o total dos pagamentos, no dia da venda, exceto o fiado, que entra quando é recebido (regime de caixa).
- Custo da venda (CMV): quantidade vezes o custo médio de cada item no momento da venda.
- Taxa da maquininha: percentual por forma de pagamento, configurado pelo dono. Vira despesa automática no dia da venda.
- Comissão: o vendedor de cada venda e o total líquido de desconto.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Abrir, fechar caixa, sangria e suprimento | Sim | Sim | Sim |
| Ver diferença de caixas anteriores | Sim | Sim | Não |
| Vender | Sim | Sim | Sim |
| Desconto até o limite | Sim | Sim | Sim |
| Liberar desconto acima do limite | Sim | Sim | Não |
| Vender fiado | Sim | Sim | Sim |
| Receber fiado | Sim | Sim | Sim |
| Cancelar venda | Sim | Sim | Não |
| Ver lista de vendas | Sim | Sim | Só do caixa aberto |
| Ver custo e margem da venda | Sim | Sim | Não |
| Cadastrar cliente | Sim | Sim | Sim |
| Cadastrar kit | Sim | Sim | Não |
| Configurar limite de desconto e taxas | Sim | Não | Não |

## Telas
1. **PDV** (`/pdv`):
   - Tela cheia, pensada para notebook.
   - À esquerda: campo do leitor sempre focado e lista de itens, com quantidade, desconto e presente.
   - À direita: cliente, vendedor, total e botão "Receber".
   - Atalhos de teclado: F2 busca, F4 receber, F8 desconto, Esc volta ao leitor.
2. **Receber:** valor de cada forma, troco ao vivo, parcelas no crédito e vencimento no fiado.
3. **Conclusão:** número da venda, troco e recibo (imprimir, e-mail, WhatsApp). "Nova venda" volta ao leitor.
4. **Caixa** (`/caixa`): abertura, sangria, suprimento, resumo por forma e fechamento com contagem do dinheiro.
5. **Vendas** (`/vendas`): lista por dia, filtro por vendedor, forma e situação. Detalhe com itens, pagamentos e cancelamento.
6. **Clientes** (`/clientes`): busca, cadastro, fiado em aberto e recebimento.
7. **Configuração** (dono): limite de desconto do caixa e taxa por forma de pagamento.

## Estados de tela
- Carregamento: esqueleto na lista e no PDV.
- Caixa fechado: o PDV mostra "Abra o caixa para vender", com o formulário de abertura.
- Sem produto ativo: "Cadastre produtos antes de vender", com link para `/produtos`.
- Código não encontrado: aviso com som, e o campo continua focado.
- Saldo insuficiente: aviso no item, sem bloquear.
- Sem internet: aviso fixo no topo e o botão de receber desligado.
- Erro ao gravar: a venda continua na tela para tentar de novo, sem duplicar.
- Sem permissão: caixa tentando cancelar ou ver vendas de outro caixa.

## Critérios de aceite
- [ ] Venda de 3 itens pelo leitor, paga em dinheiro com troco, em menos de 30 segundos de operação.
- [ ] Venda paga em duas formas (Pix e crédito em 3 vezes) fecha só quando a soma bate com o total.
- [ ] A venda baixa o estoque do local que vende e grava o custo médio de cada item.
- [ ] Venda sem saldo é concluída com aviso, e o saldo fica negativo.
- [ ] Caixa não consegue dar desconto acima do limite sem a liberação de dono ou gerente, testado no banco.
- [ ] Kit baixa o estoque de cada componente.
- [ ] Fiado sem cliente é recusado. Recebimento parcial deixa o restante em aberto.
- [ ] Cancelamento devolve o estoque e estorna os pagamentos, e o caixa não consegue cancelar, testado no banco.
- [ ] Envio repetido da mesma venda não duplica.
- [ ] Fechamento de caixa mostra o esperado e grava a diferença do dinheiro contado.
- [ ] Usuário de um tenant não lê vendas, clientes nem caixas de outro, testado no banco com RLS.

## Decisões
- [x] **Sessão de caixa:** entra no MVP, com abertura, sangria, suprimento e fechamento com contagem do dinheiro (02/12/2026).
- [x] **Desconto:** o caixa dá até 10% sem pedir, e o dono muda o número. Acima disso, dono ou gerente digita um PIN de 4 a 6 dígitos no próprio PDV, sem trocar de login. O PIN fica no perfil, guardado com hash (02/12/2026).
- [x] **Kits e combos:** combo é kit no MVP, com componentes e preço. Regra automática de preço fica para depois (02/12/2026).
- [x] **Fiado:** sem limite no MVP. Cliente com fiado vencido só compra fiado de novo com a liberação de dono ou gerente (02/12/2026).
- [x] **Crédito parcelado e taxa:** a venda entra inteira no DRE no dia, e a taxa vira despesa automática pelo percentual da forma de pagamento. O repasse real da maquininha fica para o M17 (02/12/2026).
- [x] **Recibo impresso:** pelo navegador, em impressora térmica de 80 mm, com recibo não fiscal e recibo de troca. O modelo da impressora da loja ainda será confirmado (02/12/2026).
- [x] **Vendedor:** um por venda; por padrão, quem está no caixa, com troca para outro membro da equipe (02/12/2026).
- [x] **Cancelamento:** dono e gerente, no mesmo dia da venda. Depois, só por troca ou devolução (M9) (02/12/2026).
- [x] **CPF na nota:** só se o cliente quiser, guardado para a NFC-e do M10 (02/12/2026).
- [x] **Pix:** o caixa confirma na tela que o Pix caiu, até a integração do B-02 (02/12/2026).
