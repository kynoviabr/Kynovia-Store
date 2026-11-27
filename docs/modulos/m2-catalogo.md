# M2: Catálogo

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md` e do M1.

Rascunho de 27/11/2026, com as decisões fechadas no mesmo dia.

## Objetivo
Permitir que a loja cadastre o que vende, com cada volume como item próprio de venda, para que o estoque (M3) e o PDV (M4) trabalhem sobre o mesmo cadastro.

## Escopo do MVP
- Cadastro de produto com marca, nome, tipo, concentração, gênero, foto e descrição curta.
- Variações por volume (ex.: 30 ml, 50 ml, 100 ml), cada uma com EAN, código interno, preço de venda e custo.
- Busca por nome, marca, EAN ou código interno.
- Leitura do EAN pelo leitor de código de barras no cadastro e na busca.
- Carga por planilha (.xlsx ou .csv), com prévia e erros por linha antes de gravar.
- Inativar produto ou variação sem apagar histórico.
- Etapa 6 do onboarding usa estas telas, e o checklist de ativação passa a exigir uma variação ativa com preço.

Fora do MVP:
- Saldo e movimentos de estoque (M3), incluindo a baixa por perda com aprovação, que entra no DRE (M7) pelo custo da variação.
- Kits, combos e itens de presente (M4).
- Testers e decants (M15).
- Família olfativa do produto e perfil olfativo do cliente (M16).
- Impressão de etiqueta com código de barras. Produto sem EAN usa o código interno.
- Preço promocional (de/por). Desconto é dado na venda (M4), com o limite por papel.
- Sincronização com e-commerce e Mercado Livre (M11).

## Conceitos
- **Produto:** o perfume ou item como o cliente conhece. Ex.: "Marca X · Nome Y, Eau de Parfum".
- **Variação:** o que de fato se vende e se conta no estoque. Ex.: o mesmo produto em 50 ml. Todo produto tem pelo menos uma variação. Produto sem volume (ex.: necessaire) tem uma variação única, chamada "Única".
- **Marca:** lista própria do tenant, para filtrar e padronizar a escrita.

## Regras de negócio
- O EAN é opcional, mas, quando existe, é único entre as variações do tenant e passa na validação do dígito verificador (EAN-8, EAN-13 ou UPC-A, de 12 dígitos).
- Toda variação tem um código interno único no tenant. Se o usuário não informar, o sistema gera um sequencial (ex.: `P000123`).
- Preço de venda é obrigatório para a variação ficar ativa. O custo é opcional, mas sem ele a margem do M8 fica como "sem custo" e a perda (M3) não pode ser aprovada.
- O custo do cadastro é o custo inicial. Depois, cada entrada de estoque com custo (M3) recalcula o custo médio da variação.
- Preço e custo em R$, com duas casas, maiores que zero.
- Produto ou variação nunca é apagado depois de usado em venda ou movimento de estoque. Só inativado. Variação inativa não aparece no PDV e não é encontrada pelo leitor.
- Inativar o produto inativa todas as variações. Reativar o produto não reativa variações sozinho.
- Mudança de preço ou de custo grava histórico (quem, quando, valor anterior e novo).
- O caixa não vê o custo em nenhuma tela nem pela API.
- Nome do produto é único por marca e concentração no tenant, para evitar duplicata na planilha.

## Carga por planilha
- Modelo para baixar, com uma linha por variação e estas colunas:
  `marca`, `nome`, `tipo`, `concentracao`, `genero`, `volume`, `unidade`, `ean`, `codigo`, `preco_venda`, `custo`, `ativo`.
- Linhas com a mesma `marca` + `nome` + `concentracao` viram um produto com várias variações.
- Atualização: se a linha traz um `ean` ou `codigo` que já existe, a variação é atualizada. Senão, é criada.
- Limite de 2.000 linhas por arquivo.
- Fluxo em três passos:
  1. Enviar o arquivo.
  2. Prévia: quantos produtos e variações serão criados, quantos atualizados e quais linhas têm erro, com o motivo ao lado (EAN inválido, preço vazio, EAN repetido no arquivo etc.).
  3. Confirmar. Grava só as linhas válidas, numa transação. As linhas com erro podem ser baixadas numa planilha para corrigir e reenviar.
- Números aceitam vírgula decimal (`129,90`). O arquivo é lido no navegador e enviado ao servidor em lotes, para respeitar o limite de 4,5 MB por requisição da Vercel.
- A importação grava um registro com quem enviou, quando, nome do arquivo e totais.

## Dados
Toda tabela tem `tenant_id` e `loja_id`, com RLS pelo tenant da sessão (padrão do M1).

- `marcas`: id, nome, ativo, criada em. Nome único no tenant, sem diferenciar maiúsculas.
- `produtos`: id, marca, nome, tipo, concentração, gênero, descrição, foto, ativo, criado em, atualizado em.
- `variacoes`: id, produto, nome da variação (ex.: "50 ml"), volume, unidade (ml, g, un), EAN, código interno, preço de venda, ativo, criada em, atualizada em.
- `variacoes_custo`: variação, custo, atualizado em. Tabela separada para o RLS esconder o custo do caixa.
- `historico_precos`: id, variação, campo (preço ou custo), valor anterior, valor novo, quem, quando.
- `importacoes_catalogo`: id, quem, arquivo, criadas, atualizadas, com erro, criada em.

Listas fixas no MVP (enum ou tabela de domínio):
- Tipo: perfume, cosmético, cuidados com o corpo, acessório, outro.
- Concentração (só para perfume): parfum, eau de parfum, eau de toilette, eau de cologne, body splash, outro.
- Gênero: feminino, masculino, compartilhável.

Foto no Storage, no bucket `produtos`, caminho `<tenant_id>/produto/<produto_id>/<arquivo>`, como diz o design do sistema. Uma foto por produto no MVP, com até 2 MB, em JPG, PNG ou WebP.

Índices: EAN e código interno únicos por tenant, busca por nome e marca sem acento (`unaccent` + trigram), para a busca responder rápido no PDV.

## Permissões
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Consultar produto, preço e EAN | Sim | Sim | Sim |
| Ver custo e histórico de preço | Sim | Sim | Não |
| Criar e editar produto e variação | Sim | Sim | Não |
| Inativar e reativar | Sim | Sim | Não |
| Importar planilha | Sim | Sim | Não |
| Gerenciar marcas | Sim | Sim | Não |

## Telas
1. **Produtos** (`/produtos`): cabeçalho com "Novo produto" e "Importar planilha". Busca única (nome, marca, EAN ou código; o leitor de código de barras cai direto nela). Filtros por marca, tipo e ativo. Tabela com foto, produto, marca, variações e faixa de preço.
2. **Produto** (`/produtos/novo` e `/produtos/[id]`): dados do produto, foto e uma tabela de variações editável na mesma página. Custo e histórico só para dono e gerente.
3. **Importar** (`/produtos/importar`): os três passos da carga por planilha.
4. **Marcas**: lista simples dentro de `/produtos`, num modal.
5. **Onboarding, etapa 6**: atalhos para importar ou cadastrar, mostrando quantos produtos já existem, com "Pular e fazer depois".

O caixa abre `/produtos` só para consulta, sem custo e sem botões de edição.

## Estados de tela
- Carregamento: esqueleto na tabela e no formulário.
- Vazio: "Nenhum produto cadastrado", com as ações de cadastrar e importar.
- Busca sem resultado: mostra o termo buscado e sugere cadastrar, se o usuário pode.
- Erro: mensagem e botão de tentar de novo.
- Sem permissão: caixa tentando abrir edição ou importação.
- EAN já cadastrado: erro no campo, com link para o produto que já usa o código.

## Critérios de aceite
- [ ] Dono cadastra um produto com três volumes, cada um com EAN, preço e custo.
- [ ] EAN com dígito verificador errado é recusado no formulário e na planilha.
- [ ] EAN repetido no tenant é recusado, mas o mesmo EAN em outro tenant é aceito.
- [ ] Planilha com 500 linhas, algumas com erro, mostra a prévia, grava só as válidas e devolve as com erro.
- [ ] Reimportar a mesma planilha atualiza em vez de duplicar.
- [ ] Caixa encontra o produto pelo leitor e vê o preço, mas não vê o custo, testado no banco com RLS.
- [ ] Variação inativa não aparece na busca do caixa.
- [ ] Mudança de preço grava histórico.
- [ ] Usuário de um tenant não lê produtos nem fotos de outro, testado no banco com RLS.
- [ ] A loja só passa no checklist de ativação com uma variação ativa com preço.

## Decisões
- [x] **Listas de tipo, concentração e gênero:** as do rascunho servem para a loja piloto (27/11/2026).
- [x] **Família olfativa:** fica para o M16 (27/11/2026).
- [x] **Preço promocional:** fora do MVP. Desconto só no PDV (M4) (27/11/2026).
- [x] **Produto sem EAN:** basta o código interno. Etiqueta fica para depois, junto com a escolha de uma impressora de etiqueta (27/11/2026).
- [x] **Custo:** o do cadastro é o inicial, e a entrada do M3 atualiza o custo médio (27/11/2026).
- [x] **Planilha:** vale o modelo deste documento. Se a loja piloto trouxer uma planilha própria, o modelo é ajustado (27/11/2026).
