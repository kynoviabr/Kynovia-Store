# M3: Estoque

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md`, do M1 e do M2.

Rascunho parcial de 27/11/2026. Por enquanto estão escritas as partes de locais de estoque e de perdas. Entrada, contagem inicial, saldo e movimentos entram depois.

## Locais de estoque
O estoque é guardado por **local**. Toda loja nasce com o local "Loja", que é o padrão. A loja pode criar outros, como "Depósito" ou "Casa do dono".

### Regras de negócio
- Saldo por variação **e por local**. O saldo total da variação é a soma dos locais.
- Cada local diz se **vende** ou não. O PDV só baixa de local que vende. No MVP, só um local vende por loja, e o padrão é "Loja".
- Toda entrada, contagem, perda e ajuste informa o local. O formulário já vem com o local padrão.
- **Transferência** entre locais da mesma loja: variação, quantidade, origem e destino. Gera dois movimentos (saída e entrada) e não muda o saldo total nem o DRE.
- Local com saldo não pode ser inativado. O local padrão não pode ser inativado.
- O custo da variação é o mesmo em todos os locais.
- Entrada com custo recalcula o custo médio ponderado da variação: (saldo total × custo atual + quantidade × custo da entrada) ÷ (saldo total + quantidade). O custo do cadastro (M2) é o ponto de partida.
- Transferência entre locais não precisa de aprovação.
- Um local que não vende pode passar a vender, desde que só um local venda por loja no MVP. Ao marcar o novo, o anterior deixa de vender.

### Dados
- `locais_estoque`: id, `tenant_id`, `loja_id`, nome, vende, padrão, ativo, criado em. Um único padrão por loja.
- O local "Loja" é criado no provisionamento da loja (M1), junto com as categorias de despesa e as formas de pagamento.
- Saldos, movimentos, contagens e perdas têm a coluna `local_id`.

### Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Criar, renomear e inativar local | Sim | Não | Não |
| Ver saldo por local | Sim | Sim | Só do local que vende |
| Transferir entre locais | Sim | Sim | Não |

### Relação com outros módulos
- **M4 PDV:** a venda baixa do local que vende. Se ele não tiver saldo e o depósito tiver, o PDV avisa.
- **M8 Painel e compras:** a reposição pode sugerir transferir do depósito antes de comprar.
- **M14 Multilojas (V2):** cada filial é uma `loja` com seus próprios locais. A transferência entre lojas usa o mesmo movimento, com aprovação. Como os locais já pertencem a uma `loja_id`, o M14 não exige mudar essa estrutura.

### Decisões
- [x] Estoque por local, com "Loja" como padrão (27/11/2026).
- [x] Transferência entre locais não precisa de aprovação, porque o saldo total não muda (27/11/2026).
- [x] Um local que não vende pode passar a vender, com um só local vendendo por loja no MVP (27/11/2026).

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
- A aprovação é bloqueada se a quantidade for maior que o saldo da variação no local.
- Perda aprovada ou recusada não pode ser editada. Um erro se corrige com um ajuste de estoque, que também fica registrado.
- Toda perda guarda quem registrou, quem aprovou ou recusou, e quando.

### Dados
- `perdas`: id, `tenant_id`, `loja_id`, local, variação, quantidade, motivo, observação, foto, estado (pendente, aprovada, recusada), custo unitário, valor total, registrada por, registrada em, decidida por, decidida em, motivo da recusa.
- Foto no Storage, no bucket `perdas`, caminho `<tenant_id>/perda/<perda_id>/<arquivo>`.

### Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Registrar perda | Sim | Sim | Sim |
| Ver lista de perdas | Sim | Sim | Só as próprias |
| Aprovar ou recusar | Sim | Sim | Não |
| Ver valor da perda | Sim | Sim | Não |

### Telas
- **Registrar perda:** busca da variação (leitor de código de barras ou nome), quantidade, motivo, observação e foto.
- **Perdas** (`/estoque/perdas`): abas Pendentes, Aprovadas e Recusadas. Dono e gerente aprovam ou recusam na própria lista. A barra lateral mostra quantas estão pendentes.

### Critérios de aceite
- [ ] Caixa registra uma perda, e o estoque não muda até a aprovação.
- [ ] Caixa não consegue aprovar, testado no banco com RLS.
- [ ] Gerente aprova, o estoque baixa e o valor aparece na linha "Perdas" do DRE.
- [ ] Recusa sem motivo não é aceita.
- [ ] Variação sem custo não pode ter perda aprovada.
- [ ] Perda decidida não pode ser editada.

### Decisões
- [x] Aprovam: dono e gerente (27/11/2026).
- [x] Registram: todos os papéis (27/11/2026).
- [x] Foto: opcional (27/11/2026).
- [x] Quem registrou não aprova a própria perda, exceto o dono (27/11/2026).
- [x] A perda entra no DRE no mês da aprovação (27/11/2026).
