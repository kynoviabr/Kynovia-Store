# M6: Equipe e comissão

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md`, do M1 e do M4.

Especificação de 02/12/2026, com as decisões fechadas no mesmo dia.

## Objetivo
Saber quanto cada vendedor vendeu no mês e quanto recebe de comissão, sem planilha à parte. O valor pago vira despesa no DRE (M7).

## Escopo do MVP
- Vendedores: membros da equipe e vendedores sem acesso ao sistema, só com nome e percentual.
- Percentual de comissão por vendedor, com um padrão da loja.
- Comissão calculada sobre cada venda, no mês da venda.
- Relatório do mês por vendedor: vendas, total vendido, descontos e comissão.
- Correção do vendedor de uma venda, antes do fechamento do mês.
- Fechamento do mês e registro do pagamento, que entra no DRE.
- Cada vendedor vê o próprio resultado do mês.

Fora do MVP:
- Metas e faixas de comissão (ex.: 3% até R$ 10 mil e 5% acima).
- Comissão diferente por produto, marca ou tipo.
- Divisão de uma venda entre dois vendedores.
- Folha de pagamento, adiantamentos e descontos de salário.

## Conceitos
- **Vendedor:** quem atende o cliente e ganha a comissão. Pode ser o caixa, o gerente, o dono ou alguém sem login.
- **Base da comissão:** o total pago pelo cliente, já com os descontos, sem tirar a taxa da maquininha.
- **Mês de comissão:** o mês do calendário da venda (dia 1 ao último dia), no fuso da loja.
- **Fechamento:** o dono confere o mês, fecha e registra o pagamento. Mês fechado não muda.

## Regras de negócio
- Toda venda tem um vendedor (M4). A comissão da venda é a base vezes o percentual do vendedor no momento da venda.
- O percentual fica gravado na venda, para uma mudança de percentual não alterar meses anteriores.
- Venda cancelada não tem comissão.
- Devolução (M9) desconta a comissão no mês em que a devolução acontece, pelo mesmo percentual da venda original.
- Venda com fiado: a comissão conta no mês da venda. Se o fiado nunca for pago, o dono ajusta no fechamento.
- Kits e itens de presente entram na base pelo valor vendido.
- O dono define um percentual padrão da loja (3% no início), e cada vendedor pode ter outro.
- Dono e gerente corrigem o vendedor de uma venda, com motivo, enquanto o mês não estiver fechado. A troca fica registrada.
- Fechamento:
  - o dono vê o resumo do mês e fecha;
  - o fechamento grava, por vendedor, o total vendido, a base, a comissão e as devoluções;
  - depois de fechado, nenhuma venda do mês muda de vendedor e nenhum percentual retroage.
- Pagamento: o dono marca a comissão do vendedor como paga, com data e forma. O valor entra no DRE (M7) como despesa da categoria "Comissões", na data do pagamento (regime de caixa).
- O dono pode fechar o mês e pagar depois.

## Dados
- `vendedores`: id, `tenant_id`, `loja_id`, nome, usuário (opcional, se tiver login), percentual de comissão, ativo, criado em.
- `vendas`: ganha a coluna vendedor (passa a apontar para `vendedores`) e a coluna percentual de comissão no momento da venda.
- `vendas_vendedor_historico`: venda, vendedor anterior, vendedor novo, motivo, quem, quando.
- `comissoes_fechamentos`: id, mês, fechado por, fechado em.
- `comissoes_vendedores`: fechamento, vendedor, vendas, total vendido, base, devoluções, comissão, pago em, pago por, forma de pagamento.
- Na criação da loja e na migração, cada membro ativo da equipe vira um vendedor com o percentual padrão da loja.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Cadastrar vendedor e percentual | Sim | Não | Não |
| Ver comissão de todos | Sim | Sim | Não |
| Ver a própria comissão | Sim | Sim | Sim |
| Corrigir vendedor de uma venda | Sim | Sim | Não |
| Fechar o mês e registrar pagamento | Sim | Não | Não |

## Telas
1. **Comissões** (`/comissoes`): mês escolhido no topo e tabela por vendedor com vendas, total, descontos, base, comissão e situação (aberto, fechado, pago). Clicar no vendedor mostra as vendas dele no mês.
2. **Fechar mês:** resumo e confirmação. Depois, "Registrar pagamento" por vendedor.
3. **Vendedores** (dentro de Equipe, só o dono): lista com percentual e ativo. Botão "Novo vendedor sem acesso". Membros da equipe aparecem já ligados ao login.
4. **Detalhe da venda** (M4): dono e gerente ganham o botão "Trocar vendedor", com motivo.
5. **Minha comissão:** o caixa vê só a própria linha do mês na tela Comissões.

## Estados de tela
- Carregamento: esqueleto na tabela.
- Vazio: "Nenhuma venda neste mês".
- Mês fechado: aviso e o botão de fechar some.
- Erro: mensagem e botão de tentar de novo.
- Sem permissão: caixa tentando abrir o fechamento ou os percentuais.

## Critérios de aceite
- [ ] Venda de R$ 1.000 com R$ 100 de desconto, vendedor com 3%, gera comissão de R$ 27.
- [ ] Mudar o percentual do vendedor não altera vendas já feitas.
- [ ] Venda cancelada não entra na comissão.
- [ ] Trocar o vendedor de uma venda move a comissão e grava o histórico. Em mês fechado, a troca é recusada.
- [ ] Mês fechado mostra os mesmos números depois de qualquer mudança posterior.
- [ ] Pagamento registrado aparece no DRE na categoria "Comissões", na data do pagamento.
- [ ] Caixa vê só a própria comissão, testado no banco com RLS.
- [ ] Usuário de um tenant não lê comissões de outro, testado no banco com RLS.

## Decisões
- [x] **Vendedor sem login:** entra no MVP, só com nome e percentual. O caixa escolhe o nome na venda (02/12/2026).
- [x] **Base da comissão:** total pago pelo cliente, com descontos, sem tirar a taxa da maquininha (02/12/2026).
- [x] **Fiado:** a comissão conta no mês da venda (02/12/2026).
- [x] **Percentual:** padrão da loja, com percentual próprio por vendedor. Começa em 3%; o percentual da Notavel Essence ainda será confirmado com o dono (02/12/2026).
- [x] **Mês de comissão:** mês do calendário (02/12/2026).
- [x] **Vendedor vê a própria comissão:** sim, só a própria, do mês atual e dos fechados (02/12/2026).
- [x] **Kits e presentes:** entram na base pelo valor vendido (02/12/2026).
