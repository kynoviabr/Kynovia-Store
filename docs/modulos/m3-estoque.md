# M3: Estoque

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md`, do M1 e do M2.

Especificação de 01/12/2026. Locais e perdas foram fechados em 27/11/2026, e as demais decisões em 02/12/2026.

## Objetivo
Saber quanto há de cada variação, em cada local, e por quê. Todo número de saldo é explicado por uma lista de movimentos, e o custo médio que sai daqui alimenta a margem (M8), o custo da venda e as perdas no DRE (M7).

## Escopo do MVP
- Locais de estoque, com "Loja" como padrão.
- Saldo por variação e por local.
- Entrada de mercadoria, com custo e recálculo do custo médio.
- Contagem: a inicial, para começar a usar o sistema, e as periódicas, para conferir.
- Ajuste de uma variação, com motivo.
- Transferência entre locais.
- Baixa por perda, com aprovação, que entra no DRE.
- Histórico de movimentos de cada variação.
- Estoque mínimo por variação e lista do que está abaixo dele.

Fora do MVP:
- Pedido de compra ao fornecedor e sugestão de reposição (M8).
- Cadastro de fornecedores com dados completos. No MVP, o fornecedor da entrada é um nome livre.
- Lote e validade.
- Leitura de XML da nota fiscal de compra.
- Transferência entre lojas (M14).
- Decants e testers (M15).

## Conceitos
- **Saldo:** quantas unidades da variação existem num local. A unidade de estoque é sempre a peça inteira (um frasco de 50 ml é 1 unidade).
- **Movimento:** cada mudança de saldo, com tipo, quantidade, local, custo, quem e quando. Movimento não se edita nem se apaga. Um erro se corrige com outro movimento.
- **Custo médio:** custo da variação, o mesmo em todos os locais, recalculado a cada entrada com custo.
- **Contagem:** conferência física de um local. A diferença entre o contado e o sistema vira movimento de ajuste.

## Saldo e movimentos

### Regras de negócio
- O saldo só muda por movimento. Não existe edição direta de saldo.
- Tipos de movimento:

| Tipo | Origem | Sinal | Entra no DRE |
|---|---|---|---|
| Entrada | Entrada de mercadoria | + | Não |
| Cancelamento de entrada | Entrada cancelada | − | Não |
| Contagem inicial | Primeira contagem do local | Leva o saldo ao contado | Não |
| Ajuste | Contagem periódica ou ajuste avulso | + ou − | Sim, na linha "Diferença de estoque" |
| Perda | Perda aprovada | − | Sim, na linha "Perdas" |
| Transferência | Entre locais da loja | − na origem, + no destino | Não |
| Venda | PDV (M4) | − | Pelo custo da venda (CMV) |
| Devolução | PDV (M4) | + | Estorna o CMV |

- Todo movimento guarda o custo médio da variação no momento. É esse custo que o M7 usa para valorar venda, perda e ajuste.
- Saldo negativo: a venda (M4) e a perda aprovada podem deixar o saldo abaixo de zero. Entrada cancelada e transferência são bloqueadas se faltar saldo. Ajuste e contagem levam o saldo ao valor informado.
- Dois movimentos ao mesmo tempo na mesma variação e local não podem se atropelar. O banco trava o saldo da linha antes de mudar.

### Custo médio
- Entrada com custo: (saldo total × custo atual + quantidade × custo da entrada) ÷ (saldo total + quantidade).
- Se o saldo total for zero ou negativo, o custo novo é o da entrada.
- O custo do cadastro (M2) é o ponto de partida. Mudança de custo pelo cadastro continua possível para dono e gerente e grava histórico.
- Venda, perda, ajuste e transferência não mudam o custo médio.
- Cancelamento de entrada não recalcula o custo médio para trás.

## Entrada de mercadoria

### Regras de negócio
- Dono e gerente registram. Uma entrada tem: local (já vem o padrão), data, fornecedor (texto livre, opcional), número do documento (opcional), observação e os itens.
- Cada item: variação, quantidade inteira maior que zero e custo unitário. O custo vem preenchido com o custo médio atual e pode ser trocado.
- O item é achado pelo leitor de código de barras, pelo EAN, pelo código interno ou pelo nome. Ler o mesmo código de novo soma 1 na quantidade do item.
- Variação sem custo no cadastro exige o custo na entrada.
- Variação inativa não recebe entrada. O formulário avisa e oferece abrir o produto.
- Ao confirmar, a entrada é gravada de uma vez: todos os itens ou nenhum. Cada item gera um movimento de entrada e recalcula o custo médio.
- Entrada confirmada não se edita. Pode ser cancelada por dono ou gerente, com motivo, se o saldo do local ainda cobrir todos os itens. O cancelamento gera os movimentos contrários.
- A entrada não gera despesa nem conta a pagar. O pagamento ao fornecedor é lançado no M7, se a loja quiser.
- Entrada também aceita planilha, com as colunas `ean` ou `codigo`, `quantidade` e `custo`, com prévia e erros por linha, como no M2.

### Dados
- `entradas`: id, `tenant_id`, `loja_id`, local, data, fornecedor, documento, observação, estado (confirmada, cancelada), total, criada por, criada em, cancelada por, cancelada em, motivo do cancelamento.
- `entradas_itens`: id, entrada, variação, quantidade, custo unitário.

## Contagem

### Contagem inicial
- É como a loja começa a usar o estoque. Ela informa quantas unidades tem de cada variação num local.
- Pode ser feita pela tela de contagem (leitor de código de barras, uma leitura por unidade ou quantidade digitada) ou por planilha (`ean` ou `codigo`, `quantidade`, `custo` opcional).
- Gera movimentos do tipo "contagem inicial", que levam o saldo ao número contado, e não entra no DRE. Se já houve uma entrada antes da contagem, ela não é somada duas vezes.
- Se a linha trouxer custo e a variação não tiver custo, o custo é gravado. Se já tiver, o custo é recalculado pela média, como numa entrada.
- Cada variação só tem contagem inicial uma vez por local. Depois, a conferência é por contagem periódica ou ajuste.
- A contagem inicial não é exigida para ativar a loja. O checklist mostra o aviso "Estoque ainda não contado".

### Contagem periódica
- Dono ou gerente abre uma contagem de um local, inteira ou filtrada por marca ou tipo.
- Qualquer usuário da loja pode bipar os itens enquanto ela está aberta. A tela mostra quantas unidades já foram lidas de cada variação, nunca o saldo do sistema, para não induzir a contagem.
- Ao fechar, dono ou gerente vê a lista de diferenças (sistema, contado, diferença e valor ao custo médio) e confirma.
- Variação do filtro que não foi lida conta como zero. A tela avisa quantas ficaram sem leitura antes de fechar.
- Cada diferença vira um movimento de ajuste. Contagem fechada não reabre.
- A diferença é calculada contra o saldo no momento do fechamento. Por isso, a recomendação é contar com a loja sem vender, ou o local sem movimentar.
- Só uma contagem aberta por local de cada vez.

### Ajuste avulso
- Dono ou gerente informa a quantidade correta de uma variação num local e o motivo (texto obrigatório).
- Gera um movimento de ajuste pela diferença. É a correção de um erro de entrada, de perda ou de venda.

### Dados
- `contagens`: id, `tenant_id`, `loja_id`, local, tipo (inicial, periódica), filtro, estado (aberta, fechada, cancelada), aberta por, aberta em, fechada por, fechada em.
- `contagens_itens`: contagem, variação, quantidade contada, saldo do sistema no fechamento, custo no fechamento.

## Estoque mínimo
- Cada variação pode ter um estoque mínimo, somando todos os locais. É opcional.
- A tela de estoque tem o filtro "Abaixo do mínimo". O painel do M8 usa a mesma regra para a reposição.

## Locais de estoque
O estoque é guardado por **local**. Toda loja nasce com o local "Loja", que é o padrão. A loja pode criar outros, como "Depósito" ou "Casa do dono".

### Regras de negócio
- Saldo por variação **e por local**. O saldo total da variação é a soma dos locais.
- Cada local diz se **vende** ou não. O PDV só baixa de local que vende. No MVP, só um local vende por loja, e o padrão é "Loja".
- Toda entrada, contagem, perda e ajuste informa o local. O formulário já vem com o local padrão.
- **Transferência** entre locais da mesma loja: variação, quantidade, origem e destino. Gera dois movimentos (saída e entrada) e não muda o saldo total nem o DRE.
- Local com saldo não pode ser inativado. O local padrão não pode ser inativado.
- O custo da variação é o mesmo em todos os locais.
- Entrada com custo recalcula o custo médio ponderado da variação, pela fórmula da seção "Custo médio".
- Transferência entre locais não precisa de aprovação.
- Um local que não vende pode passar a vender, desde que só um local venda por loja no MVP. Ao marcar o novo, o anterior deixa de vender.

### Dados
- `locais_estoque`: id, `tenant_id`, `loja_id`, nome, vende, padrão, ativo, criado em. Um único padrão por loja.
- O local "Loja" é criado no provisionamento da loja (M1), junto com as categorias de despesa e as formas de pagamento. A migração do M3 também cria o local nas lojas que já existem.
- Saldos, movimentos, contagens e perdas têm a coluna `local_id`.

### Relação com outros módulos
- **M4 PDV:** a venda baixa do local que vende. Se ele não tiver saldo e o depósito tiver, o PDV avisa.
- **M8 Painel e compras:** a reposição pode sugerir transferir do depósito antes de comprar.
- **M14 Multilojas (V2):** cada filial é uma `loja` com seus próprios locais. A transferência entre lojas usa o mesmo movimento, com aprovação. Como os locais já pertencem a uma `loja_id`, o M14 não exige mudar essa estrutura.

## Baixa por perda

### Regras de negócio
- Qualquer usuário da loja (dono, gerente ou caixa) registra uma perda: local, variação, quantidade, motivo, observação e foto opcional.
- Motivos: estragou, quebrou, venceu, extraviou, outro. "Outro" exige observação.
- A perda registrada fica **pendente** e não mexe no estoque.
- Dono e gerente aprovam ou recusam. A recusa exige motivo.
- Quem registrou não aprova a própria perda, exceto o dono.
- Ao aprovar:
  - o estoque da variação baixa na quantidade informada, com um movimento do tipo "perda";
  - o valor da perda é a quantidade vezes o custo da variação no momento da aprovação;
  - o valor entra no DRE (M7) na linha "Perdas", no mês da aprovação.
- A aprovação é bloqueada se a variação não tiver custo cadastrado, para a perda não entrar com valor zero.
- A aprovação vale mesmo se a quantidade for maior que o saldo da variação no local: o saldo fica negativo, como na venda, e se acerta na contagem ou num ajuste.
- Perda aprovada ou recusada não pode ser editada. Um erro se corrige com um ajuste de estoque, que também fica registrado.
- Toda perda guarda quem registrou, quem aprovou ou recusou, e quando.

### Dados
- `perdas`: id, `tenant_id`, `loja_id`, local, variação, quantidade, motivo, observação, foto, estado (pendente, aprovada, recusada), custo unitário, valor total, registrada por, registrada em, decidida por, decidida em, motivo da recusa.
- Foto no Storage, no bucket `perdas`, caminho `<tenant_id>/perda/<perda_id>/<arquivo>`.

## Dados gerais
Toda tabela tem `tenant_id` e `loja_id`, com RLS pelo tenant e pela loja da sessão (padrão do M1).

- `saldos`: variação, local, quantidade, atualizado em. Chave única por variação e local. Só muda por função do banco, nunca por escrita direta do app.
- `movimentos`: id, variação, local, tipo, quantidade (com sinal), custo unitário no momento, saldo do local depois do movimento, origem (tipo e id: entrada, contagem, perda, transferência, venda), observação, quem, quando.
- `variacoes_estoque`: variação, estoque mínimo. Tabela separada para não mexer nas permissões de coluna do M2.
- Movimentos com índice por variação e data, para o histórico abrir rápido.
- O valor do estoque (saldo × custo médio) só aparece para dono e gerente, como o custo no M2.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Ver saldo | Sim | Sim | Só do local que vende |
| Ver custo e valor do estoque | Sim | Sim | Não |
| Ver histórico de movimentos | Sim | Sim | Não |
| Registrar e cancelar entrada | Sim | Sim | Não |
| Abrir e fechar contagem | Sim | Sim | Não |
| Bipar itens numa contagem aberta | Sim | Sim | Sim |
| Ajuste avulso | Sim | Sim | Não |
| Transferir entre locais | Sim | Sim | Não |
| Criar, renomear e inativar local | Sim | Não | Não |
| Definir estoque mínimo | Sim | Sim | Não |
| Registrar perda | Sim | Sim | Sim |
| Ver lista de perdas | Sim | Sim | Só as próprias |
| Aprovar ou recusar perda | Sim | Sim | Não |
| Ver valor da perda | Sim | Sim | Não |

## Telas
1. **Estoque** (`/estoque`): busca única (o leitor cai nela), filtros por marca, tipo, local e "Abaixo do mínimo". Tabela com variação, saldo por local, total, mínimo e, para dono e gerente, custo médio e valor. No topo, o valor total do estoque. Ações: "Nova entrada", "Contagem", "Transferir", "Registrar perda".
2. **Variação no estoque** (`/estoque/[variacao]`): saldo por local, estoque mínimo editável, botões de ajuste e transferência, e o histórico de movimentos com filtros por tipo e período.
3. **Entradas** (`/estoque/entradas`): lista por data, fornecedor e total. **Nova entrada** (`/estoque/entradas/nova`): cabeçalho e tabela de itens alimentada pelo leitor, com total ao vivo. Link para importar por planilha.
4. **Contagens** (`/estoque/contagens`): lista e botão "Nova contagem". Na contagem aberta, a tela de leitura (campo do leitor sempre focado, última leitura em destaque, desfazer a última leitura). No fechamento, a lista de diferenças.
5. **Perdas** (`/estoque/perdas`): abas Pendentes, Aprovadas e Recusadas. Dono e gerente aprovam ou recusam na própria lista. A barra lateral mostra quantas estão pendentes.
6. **Locais** (`/estoque/locais`, só dono): criar, renomear, marcar o que vende, inativar.
7. **Onboarding:** a etapa 6 ganha o atalho "Contar o estoque inicial", depois do catálogo, com "Pular e fazer depois".

O caixa vê `/estoque` só com o saldo do local que vende, sem custo, e com a ação "Registrar perda".

## Estados de tela
- Carregamento: esqueleto na tabela e no formulário.
- Vazio: "Nenhum saldo ainda", com as ações de contagem inicial e de entrada.
- Sem catálogo: "Cadastre produtos antes de lançar estoque", com link para `/produtos`.
- Erro: mensagem e botão de tentar de novo.
- Sem permissão: caixa tentando abrir entrada, contagem ou locais.
- Código não encontrado na leitura: aviso com som, e o campo continua focado para a próxima leitura.
- Saldo insuficiente (transferência, cancelamento de entrada, perda): erro perto da quantidade, com o saldo atual.

## Critérios de aceite
- [ ] Contagem inicial por planilha com 500 linhas, algumas com erro, mostra a prévia e grava só as válidas.
- [ ] Entrada com 3 itens lida pelo leitor grava os 3 movimentos e recalcula o custo médio pela fórmula.
- [ ] Ler o mesmo EAN duas vezes na entrada soma 1 na quantidade.
- [ ] Cancelamento de entrada sem saldo suficiente é recusado.
- [ ] Contagem periódica com uma falta e uma sobra gera dois ajustes, e o saldo final é o contado.
- [ ] Ajuste avulso sem motivo é recusado.
- [ ] Transferência move o saldo entre locais sem mudar o total nem o custo.
- [ ] Caixa vê o saldo do local que vende, mas não vê custo, valor nem histórico, testado no banco com RLS.
- [ ] Caixa não consegue fazer entrada, ajuste nem transferência, testado no banco com RLS.
- [ ] Ninguém altera `saldos` ou `movimentos` por escrita direta, testado no banco.
- [ ] Usuário de um tenant não lê saldos nem movimentos de outro, testado no banco com RLS.
- [ ] Duas entradas simultâneas da mesma variação terminam com o saldo certo.
- [ ] Caixa registra uma perda, e o estoque não muda até a aprovação.
- [ ] Caixa não consegue aprovar perda, testado no banco com RLS.
- [ ] Gerente aprova a perda, o estoque baixa e o valor fica gravado para a linha "Perdas" do DRE.
- [ ] Perda maior que o saldo é aprovada, e o saldo fica negativo.
- [ ] Recusa de perda sem motivo não é aceita.
- [ ] Variação sem custo não pode ter perda aprovada.
- [ ] Perda decidida não pode ser editada.
- [ ] Toda loja existente ganha o local "Loja" na migração, e toda loja nova nasce com ele.

## Decisões
- [x] Estoque por local, com "Loja" como padrão (27/11/2026).
- [x] Transferência entre locais não precisa de aprovação, porque o saldo total não muda (27/11/2026).
- [x] Um local que não vende pode passar a vender, com um só local vendendo por loja no MVP (27/11/2026).
- [x] Perda: aprovam dono e gerente, registram todos os papéis, foto opcional (27/11/2026).
- [x] Quem registrou a perda não a aprova, exceto o dono (27/11/2026).
- [x] A perda entra no DRE no mês da aprovação (27/11/2026).
- [x] **Venda sem saldo:** o PDV vende com aviso, e o saldo fica negativo e em destaque. Entrada cancelada e transferência continuam bloqueadas sem saldo (02/12/2026).
- [x] **Perda sem saldo:** a perda aprovada baixa o estoque mesmo sem saldo, porque o produto quebrado existe e o saldo é que está errado. Mudou depois do teste da loja piloto, em que uma perda ficou travada com saldo −10 (02/12/2026).
- [x] **Estoque inicial:** planilha própria da contagem, fora da planilha do catálogo (02/12/2026).
- [x] **Ativação:** a contagem inicial não é exigida. O checklist só avisa (02/12/2026).
- [x] **Diferença de estoque:** ajustes entram no DRE ao custo médio, na linha "Diferença de estoque", separada de "Perdas" (02/12/2026).
- [x] **Cancelamento de entrada:** não recalcula o custo médio para trás (02/12/2026).
- [x] **Entrada e fornecedor:** a entrada não gera conta a pagar. O pagamento é despesa do M7 (02/12/2026).
- [x] **Contagem:** o caixa pode bipar numa contagem aberta, sem ver o saldo do sistema (02/12/2026).
- [x] **Ajuste avulso:** sem aprovação. O painel do dono (M8) mostra os ajustes da semana, com quem fez e o valor (02/12/2026).
