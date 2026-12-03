# M4: Vitrine

Versão: MVP, lançamento em 12/12/2026. Complementa o M4 (PDV). Depende do M2 (catálogo e fotos), do M3 (saldo), do M6 (vendedor da venda) e do M8 (ranking de mais vendidos).

Decisões fechadas em 03/12/2026 (lista no fim).

## Objetivo
Achar e vender produtos olhando, como numa loja virtual: foto, nome e preço, com os mais vendidos primeiro. A equipe monta a venda na vitrine, no balcão ou no salão com um tablet, e finaliza no PDV de sempre.

## Escopo do MVP
- Item **Vitrine** no menu, logo abaixo do PDV.
- Uma lista única de cartões, com os mais vendidos no topo e o resto do catálogo em seguida, carregada aos poucos enquanto a tela rola, até acabar.
- Busca e filtros sobre a mesma lista.
- Detalhe do produto: foto maior, descrição e todos os tamanhos.
- "Incluir na venda" em cada tamanho, com carrinho guardado no banco.
- "Ir para o PDV" abre o PDV com os itens do carrinho.
- "Mandar para o caixa": a vendedora monta a venda no salão e o caixa a puxa no PDV.

Fora do MVP:
- Loja virtual para o cliente comprar sozinho (M11).
- Família olfativa e notas do perfume (perfil olfativo, M16).
- Reserva de estoque pelo carrinho.
- Comparar produtos e lista de desejos.

## Conceitos
- **Cartão:** um produto, com todos os tamanhos (variações) dentro dele.
- **Vendas em 90 dias:** unidades vendidas de todos os tamanhos do produto nos últimos 90 dias, sem as vendas canceladas e menos as devolvidas. É o que ordena a vitrine.
- **Carrinho:** a venda em montagem de uma pessoa da equipe. Guarda só tamanho e quantidade; o preço é lido na hora, no PDV.
- **Carrinho enviado:** carrinho que a vendedora mandou para o caixa finalizar.

## Regras de negócio

### Lista
- Ordem padrão: vendas em 90 dias, do maior para o menor. Empate e produtos sem venda: os cadastrados mais recentemente primeiro.
- Os esgotados (nenhum tamanho com saldo na loja) vão para o fim da lista, na mesma ordem entre eles.
- Os 12 primeiros da ordem padrão, sem filtro, ganham o selo "Mais vendido". O selo acompanha o produto mesmo quando ele aparece num filtro.
- A lista chega de 24 em 24 produtos, enquanto a tela rola. No fim: "Você viu todos os produtos".
- Entram os produtos ativos com pelo menos um tamanho ativo e com preço. Kits entram com o selo "Kit".
- Produto inativo ou sem preço não aparece.

### Cartão
- Foto, marca, nome, concentração (perfumes) e o preço de cada tamanho: "50 ml · R$ 289,90".
- Sem foto: espaço neutro com a inicial da marca.
- Disponibilidade de cada tamanho: "Disponível", "Últimas unidades" (1 ou 2 na loja) ou "Esgotado". O número exato fica na tela do produto em Estoque, para quem tem acesso.
- Nunca mostra custo, margem nem markup.

### Busca e filtros
- Busca por nome, marca, código ou EAN, sem acento. O leitor de código de barras funciona no campo: EAN exato abre o detalhe do produto.
- Com busca, os resultados mais parecidos vêm primeiro; o empate segue as vendas em 90 dias.
- Filtros: marca, tipo, gênero, concentração, volume (faixas: até 30 ml, 31 a 60, 61 a 100, mais de 100), faixa de preço (de e até) e "Só com estoque".
- Ordem: mais vendidos (padrão), menor preço, maior preço e A–Z. Por preço, vale o menor preço entre os tamanhos.
- Os filtros ficam no endereço da página. Sem resultado: "Nenhum produto com esses filtros", com "Limpar filtros".

### Carrinho
- Cada pessoa da equipe tem um carrinho por vez. "Incluir na venda" põe 1 unidade do tamanho; incluir de novo soma 1.
- O cartão mostra "✓ 2 na venda". Uma barra fica fixa no topo: "Venda: 3 itens · R$ 739,70", com "Ver itens", "Ir para o PDV" e "Mandar para o caixa".
- Sem saldo na loja, o tamanho não entra pela vitrine. O PDV continua com a regra dele para venda sem saldo.
- O carrinho não reserva estoque. O saldo é conferido de novo quando a venda é finalizada.
- O preço exibido é o preço atual. Se mudar antes da venda, o PDV usa o novo.
- Incluir na venda exige caixa aberto na loja. Sem caixa aberto, a vitrine serve só para consulta e o botão avisa "Abra o caixa para vender".
- O carrinho some sozinho no fim do dia (horário de São Paulo) se não virar venda.

### Ir para o PDV e mandar para o caixa
- **Ir para o PDV:** abre o PDV com os itens do carrinho de quem está usando. A venda continua igual a hoje: desconto, cliente, presente, pagamento e recibo.
- **Mandar para o caixa:** o carrinho vira "enviado", com o nome de quem montou. Pode ter um nome de cliente opcional, para o caixa reconhecer a venda ("Maria, vestido azul").
- No PDV, um aviso "2 vendas esperando" lista os carrinhos enviados. O caixa escolhe um, e os itens entram na venda. Se a venda atual já tem itens, o PDV pergunta se junta ou se troca.
- Quem montou o carrinho vira o vendedor da venda (M6), se for um vendedor da loja. O caixa pode trocar, como hoje.
- Um carrinho enviado só pode ser puxado por um caixa por vez. Depois de finalizado, some da lista. O caixa também pode descartar um carrinho enviado, com confirmação.
- Venda finalizada no PDV apaga o carrinho que a originou.

## Dados
- `carrinhos`: id, `tenant_id`, `loja_id`, dono do carrinho (usuário), vendedor, estado (montando, enviado, em uso), nome de referência do cliente, enviado em, puxado por, criado em, atualizado em, expira em.
- `carrinhos_itens`: id, carrinho, variação, quantidade, incluído em.
- Funções do banco, todas `security definer` com papel conferido:
  - `vitrine(filtros, pagina)`: os cartões da página, já filtrados e ordenados, com tamanhos, preços, disponibilidade, descrição e selo. O detalhe do produto usa os dados do próprio cartão.
  - `carrinho_atual()`, `carrinho_incluir(variacao, quantidade)`, `carrinho_alterar(item, quantidade)` e `carrinho_limpar()`.
  - `carrinho_enviar(cliente_referencia)`, `carrinhos_enviados()`, `carrinho_puxar(carrinho)` e `carrinho_descartar(carrinho)`.
- O app lê `carrinhos` e `carrinhos_itens` por RLS: cada pessoa lê o próprio carrinho; dono, gerente e caixa leem os enviados da loja.
- A venda finalizada guarda de qual carrinho veio, para apagá-lo na mesma transação.
- As fotos usam o bucket privado `produtos` (M2), com links assinados e tamanho reduzido para a grade.
- Índices para a ordem da vitrine: vendas por variação e data, e a busca sem acento que o catálogo já tem.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Ver a vitrine e o detalhe | Sim | Sim | Sim |
| Incluir na venda e ir para o PDV | Sim | Sim | Sim |
| Mandar para o caixa | Sim | Sim | Sim |
| Puxar e descartar carrinho enviado | Sim | Sim | Sim |
| Ver custo e margem pela vitrine | Não | Não | Não |

## Telas
1. **Vitrine** (`/vitrine`): barra de busca e filtros, barra fixa da venda, grade de cartões (2 colunas no celular, 3 no tablet, 4 ou 5 no computador) e rolagem até o fim.
2. **Detalhe do produto:** painel lateral (ou tela cheia no celular) com foto maior, descrição, tamanhos e "Incluir na venda".
3. **Itens da venda:** painel com os itens, quantidades e total, para ajustar antes de ir para o PDV.
4. **PDV:** aviso "Vendas esperando" e a lista de carrinhos enviados.

## Estados de tela
- Carregando: esqueleto dos cartões. Carregando mais no fim da rolagem: uma linha de esqueletos, sem pular a tela.
- Vazio: catálogo sem produtos: "Nenhum produto na vitrine", com link para Produtos (dono e gerente). Com filtro: "Nenhum produto com esses filtros".
- Erro: mensagem e "Tentar de novo", também para a página seguinte da rolagem.
- Caixa fechado: aviso no topo e botões de incluir desligados, com o motivo.
- Envio em andamento: "Incluindo…" e "Enviando…", sem envio duplo.
- Carrinho enviado puxado por outro caixa ao mesmo tempo: "Outro caixa já abriu esta venda."

## Critérios de aceite
- [ ] Sem filtro, a vitrine abre com o produto mais vendido em 90 dias no topo e mostra todos os produtos ativos ao rolar até o fim.
- [ ] Os esgotados aparecem depois de todos os que têm saldo.
- [ ] Filtro "Feminino + EDP" mostra só esses, na mesma ordem.
- [ ] Ler um EAN no campo de busca abre o detalhe do produto.
- [ ] A vitrine não mostra custo, margem nem markup para nenhum papel.
- [ ] "Incluir na venda" duas vezes no mesmo tamanho deixa quantidade 2; "Ir para o PDV" abre a venda com esse item.
- [ ] A vendedora manda o carrinho para o caixa; o caixa puxa no PDV, finaliza, e o carrinho some. O vendedor da venda é quem montou.
- [ ] Dois caixas puxando o mesmo carrinho: só um consegue.
- [ ] Sem caixa aberto, não se inclui item na venda.
- [ ] Carrinho não finalizado some no dia seguinte.
- [ ] Usuário de um tenant não lê carrinhos nem a vitrine de outro, testado no banco com RLS.

## Decisões fechadas (03/12/2026)
1. **Ordem da lista.** Mais vendidos primeiro, rolando até o fim do catálogo; filtros e busca usam a mesma lista e a mesma rolagem.
2. **Período dos mais vendidos.** 90 dias.
3. **Carrinho.** Guardado no banco, um por pessoa, com "Mandar para o caixa" para a venda montada no salão.
4. **Esgotados.** Aparecem no fim da lista, com "Esgotado".
5. **Saldo no cartão.** "Disponível", "Últimas unidades" (1 ou 2) ou "Esgotado", sem o número exato, porque a tela pode ficar à vista do cliente no salão.
6. **Menu.** "Vitrine" logo abaixo do PDV, para dono, gerente e caixa.
