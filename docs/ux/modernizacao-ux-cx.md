# Kynovia Store: avaliação de UX e CX e plano de modernização

Decisões fechadas em 04/12/2026. Avaliação feita no ambiente local, como dono, em desktop (1440 px), tablet (768 px) e celular (375 px), com leitura do código das telas.

## 1. Resumo

A base é boa. Os tokens são consistentes, os estados de carregamento, vazio e erro existem, e os textos estão em português simples. As regras de negócio também estão bem resolvidas: fiado, PIN de liberação e permissão por papel.

O que separa o produto de um SaaS moderno é a casca, não as telas:
- não funciona no celular;
- a navegação é uma lista plana de 13 itens;
- não há retorno visual depois das ações;
- os filtros pedem clique em "Buscar";
- cada tela tem uma largura diferente.

Quase tudo se corrige em componentes compartilhados, sem refazer as telas uma a uma.

## 2. O que está bom e fica
- Paleta Kynovia (navy e roxo), tipografia DM Sans e Inter, raios e sombras leves.
- Estado sempre com ícone ou texto, nunca só a cor.
- Início com "Precisa da sua atenção": é o melhor padrão do produto e deve virar referência.
- PDV com atalhos de teclado (F2, F4, F8).
- Configurações reunidas em seções por assunto.

## 3. Problemas encontrados

Gravidade: **Alta** impede o uso ou quebra a confiança; **Média** atrasa ou confunde; **Baixa** é acabamento.

| # | Problema | Onde | Gravidade |
|---|---|---|---|
| 1 | No celular a barra lateral fica fixa e ocupa 60% da tela. O PDV e o Início ficam ilegíveis, com uma palavra por linha. O dono não consegue olhar a loja pelo celular. | Casca do app | Alta |
| 2 | Não há aviso de "Salvo", "Venda registrada" etc. depois das ações. Cada tela resolve de um jeito, ou não resolve. | Todas | Alta |
| 3 | Menu plano com 13 itens, sem grupos. Vender, Financeiro e Estoque aparecem misturados. | Barra lateral | Média |
| 4 | Filtros só valem depois de clicar em "Buscar", "Ver" ou "Filtrar". | Produtos, Estoque, Clientes, Vendas, Relatórios, Vitrine | Média |
| 5 | Cinco larguras de página diferentes (3xl, 4xl, 5xl, 6xl e 7xl), mais 15 telas em largura total. Ao trocar de tela, o conteúdo "pula". | Todas | Média |
| 6 | Não há busca global. Para achar um cliente, uma venda ou um produto é preciso abrir a tela certa primeiro. | Todas | Média |
| 7 | O mesmo aviso "A loja ainda está em configuração" se repete em Início (duas vezes) e em Produtos. | Início, Produtos | Média |
| 8 | Abas de Estoque levam para fora da área: "Recompra" abre Relatórios e "Locais" abre Configurações. | Estoque | Média |
| 9 | Textos com erro de concordância: "Sem vendas em o mês anterior", "em sexta-feira passada". | Início | Baixa |
| 10 | Gráfico "Vendas por dia" mostra o mês inteiro com quase tudo vazio; as barras ficam espremidas à esquerda. | Início | Baixa |
| 11 | Produto sem foto aparece como uma letra solta num quadro cinza grande. Na vitrine, parece catálogo quebrado. | Vitrine, Produtos | Baixa |
| 12 | Nome da loja, usuário e "Sair" ficam no rodapé da barra lateral, sem avatar nem menu da conta. | Casca do app | Baixa |
| 13 | Faltam peças de interface comuns em SaaS: aviso rápido (toast), menu suspenso, dica (tooltip), painel lateral (sheet), abas, busca de comandos e avatar. | Componentes | Média |

## 4. CX: a experiência de quem usa e de quem compra

**Lojista (dono, gerente e caixa)**
- Primeiro acesso: o assistente funciona, mas depois dele não há uma lista de "próximos passos" (cadastrar produtos, convidar equipe, abrir caixa). Propor um checklist no Início, que some quando estiver completo.
- Ajuda: não existe ajuda dentro do app. Propor um botão "Ajuda" com respostas curtas por tela e o contato da Kynovia.
- Novidades: quando uma função nova entra, ninguém fica sabendo. Propor um aviso discreto de "Novidade" no item do menu.

**Cliente da loja**
- O recibo já é digital. Próximos passos: mensagem de pós-venda e de lembrete de fiado pelo WhatsApp, sempre pela Aura, e um programa de fidelidade simples. Ficam para depois do piloto, cada um com sua especificação.

## 5. Plano por fases

### Fase 1: antes do piloto (até 12/12)
Só mudanças de casca e componentes compartilhados, sem mexer em regra de negócio nem no banco.
1. **Casca responsiva**
   - Barra lateral recolhível no desktop.
   - Menu em gaveta no celular e no tablet, aberto por um botão no topo.
   - Barra superior com o nome da tela, a loja e o menu da conta (avatar, papel, Minha conta, Sair).
2. **Menu agrupado**
   - Vender: PDV, Vitrine e Vendas.
   - Clientes: Clientes e Fiado.
   - Catálogo e estoque: Produtos e Estoque.
   - Financeiro: Despesas, DRE e Comissões.
   - Análises: Relatórios.
   - Configurações continua no fim.
   - O caixa vê só o que usa.
3. **Avisos de retorno (toast)** padronizados: sucesso, erro com "Tentar de novo" e desfazer onde fizer sentido.
4. **Filtros instantâneos**: a busca aplica enquanto a pessoa digita (com pausa curta), e os selects aplicam na hora. O filtro continua no endereço da página, para poder compartilhar o link.
5. **Três larguras de página**: formulário e detalhe (4xl), lista (6xl) e painel/PDV (2xl de tela).
6. **PDV e Início legíveis no celular**: o carrinho embaixo e o total fixo no rodapé.
7. **Correções de texto e do gráfico do Início**: o gráfico mostra só até hoje.

### Fase 2: logo depois do piloto
8. **Busca global (Ctrl+K / ⌘K)** para produto, cliente, venda e ir para qualquer tela.
9. **Central de atenção** no topo, com fiado vencido, perdas pendentes, caixa sem fechamento e estoque abaixo do mínimo. Reaproveita o "Precisa da sua atenção".
10. **Checklist de primeiros passos** no Início, no lugar dos avisos repetidos de configuração.
11. **Tabelas padronizadas**: cabeçalho fixo, ordenação por coluna, ações da linha num menu e paginação igual em todas.
12. **Foto ausente com cara de produto**: ícone do tipo (frasco, creme) em fundo suave, em vez da letra.
13. **Abas de Estoque** só com o que é de Estoque.

Situação em 05/12/2026: itens 8 a 13 feitos em homologação.
- Busca global no topo e com ⌘K / Ctrl+K: telas, produtos, clientes e venda pelo número.
- Sino de avisos no topo (`central_atencao()`), com as mesmas regras do "Precisa da sua atenção" do Início.
- Tabelas: cabeçalho fixo, ordenação por coluna no endereço (Clientes, Vendas, Despesas e Fiado), ações secundárias no menu "⋯" (Despesas e Equipe) e paginação única (Produtos e Estoque).
- Falta na ordenação: Produtos e Estoque são paginados no banco e só ordenam quando `buscar_catalogo` e `buscar_estoque` aceitarem ordem.

### Fase 3: evolução
14. Ajuda dentro do app e aviso de novidades.
15. Início por papel: o caixa vê a meta do dia e ações rápidas; o dono vê o painel.
16. Modo escuro, se os lojistas pedirem.
17. CX do cliente da loja: pós-venda e lembrete de fiado pela Aura, e fidelidade.

## 5A. Direção visual: vidro, camadas flutuantes e alta definição

Pedido do dono em 04/12/2026: um visual realmente moderno, com vidro (glass), elementos flutuantes e alta definição. A proposta é **vidro com propósito**. O vidro e a profundidade marcam o que flutua sobre o trabalho (navegação, menus, avisos, janelas). O conteúdo operacional fica em superfície sólida e nítida, para ler rápido no balcão e manter contraste.

### Onde entra vidro
| Camada | Como fica |
|---|---|
| Barra lateral | Painel flutuante, solto da borda (margem de 12 px e raio de 16 px), em navy translúcido com desfoque. Item ativo em pílula roxa com brilho suave. Recolhe para uma coluna só de ícones. |
| Barra superior | Fixa no topo, em vidro claro com desfoque. O conteúdo passa por baixo ao rolar. Tem o nome da tela, a busca (⌘K), os avisos e o avatar. |
| Janelas, menus, dicas e avisos rápidos | Vidro claro, borda de luz de 1 px no topo e sombra em camadas (contato + difusa). Entram com animação curta de escala e opacidade. |
| Gaveta do celular e busca ⌘K | Vidro sobre o fundo escurecido e desfocado. |
| Barra de total do PDV no celular | Flutuante no rodapé, em vidro, com o botão Receber sempre visível. |
| Entrar, criar conta, convite e assistente inicial | Vitrine da marca: fundo com luz suave da paleta Kynovia e cartão de vidro centralizado. |

### Onde não entra vidro
Tabelas, formulários, carrinho do PDV, recibos e relatórios. Ficam em cartões sólidos e brancos, com borda fina e sombra leve. Vidro atrás de números e texto pequeno prejudica a leitura e pesa no computador simples do balcão.

### Alta definição
- **Bordas finas:** linhas de 1 px com cor translúcida, nítidas em tela retina, e borda de luz interna nos elementos flutuantes.
- **Sombras em camadas:** uma de contato curta e uma difusa longa, nunca uma sombra única pesada.
- **Raios:** card 14 px, painel flutuante 16 px, janela 20 px, botão 8 px e pílulas para filtros e estados.
- **Números:** algarismos tabulares em valores e tabelas, e o valor principal maior e mais leve (peso 500), como nos painéis financeiros modernos.
- **Ícones:** Lucide com traço de 1,75 e tamanho único por contexto.
- **Movimento:** 150 a 250 ms com saída suave. Hover levanta o cartão 1 px. Os números do Início contam até o valor ao abrir. Quem pede menos movimento no sistema não vê animação.
- **Esqueletos de carregamento** com brilho suave, no lugar de blocos cinza parados.

### Desempenho e acessibilidade
- O desfoque só vale onde o navegador suporta. Sem suporte, a camada fica sólida com 96% de opacidade.
- Texto sobre vidro sempre com contraste mínimo de 4,5:1, verificado com os tokens.
- No máximo duas camadas de vidro visíveis ao mesmo tempo (por exemplo, barra superior e menu aberto).

### Regra do CLAUDE.md que muda
Hoje o CLAUDE.md diz: "Não usar gradiente, sombra forte ou efeito decorativo nas telas operacionais." A nova regra passa a ser: "Vidro, desfoque e sombra em camadas só nas camadas flutuantes (navegação, menus, janelas, avisos) e nas telas de entrada. Conteúdo operacional (tabelas, formulários, PDV, relatórios) em superfície sólida. Gradiente só como luz de fundo nas telas de entrada."

## 6. Decisões (fechadas em 04/12/2026)
1. **Escopo até 12/12.** Só a Fase 1. A Fase 2 entra logo depois do piloto, para não arriscar o lançamento.
2. **Navegação.** Barra lateral agrupada e recolhível, com barra superior. Menu só no topo não comporta 12 itens.
3. **Modo escuro.** Não agora. Telas de balcão ficam claras, e o modo escuro dobra o trabalho de validação de cores.
4. **Identidade visual.** Manter a paleta e as fontes Kynovia e modernizar pela estrutura (casca, espaçamento, componentes), não trocando a marca.
5. **Peças novas de interface.** Adicionar do shadcn/ui: sonner (toast), dropdown-menu, tooltip, sheet, tabs, command e avatar. Não criar versões próprias.
6. **Celular.** Garantir no celular, na Fase 1, Início, PDV, Vitrine, Vendas, Clientes e Fiado. As telas de cadastro pesado (importar planilha, contagem) ficam para tablet e desktop, com um aviso no celular.

## 7. Decisões da direção visual (fechadas em 04/12/2026)
7. **Vidro com propósito.** Vidro e profundidade só nas camadas flutuantes e nas telas de entrada, com o conteúdo operacional sólido. A alternativa, vidro em tudo, compromete a leitura no balcão.
8. **Entra na Fase 1.** Fazer a direção visual junto com a nova casca, porque são as mesmas peças (barra lateral, barra superior, janelas, avisos). O prazo de 12/12 se mantém.
9. **Atualizar o CLAUDE.md** com a nova regra de efeitos visuais descrita na seção 5A.
10. **Luz de fundo da marca** nas telas de entrada e no assistente: sim, com as cores da paleta Kynovia em baixa intensidade.
