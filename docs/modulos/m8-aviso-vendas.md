# M8: Aviso de vendas (cifrão na barra superior)

Versão: especificação de 05/12/2026, com as decisões fechadas no mesmo dia. Depende de `docs/01-design-sistema.md`, do M4 (PDV, que grava as vendas), do M8 (painel e central de atenção) e da Fase 2 de `docs/ux/modernizacao-ux-cx.md` (barra superior com busca e sino).

## Objetivo
Quem cuida da loja saber que uma venda aconteceu sem precisar abrir a tela de Vendas. O cifrão fica ao lado do sino, mostra quantas vendas chegaram desde a última olhada e fica verde quando há venda nova. É uma boa notícia, por isso não se mistura com o sino, que só mostra o que precisa de ação.

## Escopo
- Ícone de cifrão na barra superior, entre a busca e o sino.
- Número de vendas novas desde a última vez que a pessoa abriu o cifrão.
- Ícone verde enquanto houver venda nova; cor normal quando não houver.
- Ao clicar: lista das últimas vendas, total do dia e link para Vendas.
- Atualização a cada minuto, mais ou menos, enquanto a aba estiver visível, e também ao trocar de tela e ao voltar para a aba.

Fora deste rascunho:
- Atualização em tempo real (fica preparada; ver "Evolução").
- Aviso no canto da tela (toast) e som.
- Notificação no celular com o sistema fechado (M13).

## Conceitos
- **Venda nova:** venda concluída da loja atual, criada depois da última vez que a pessoa abriu o cifrão. Venda cancelada não conta. Se uma venda for cancelada antes de ser vista, ela some da contagem.
- **Última olhada:** data e hora em que a pessoa abriu o cifrão pela última vez, por pessoa e por loja. Fica gravada no banco, não no navegador, para valer igual no celular e no computador e para não guardar dados da loja no localStorage.
- **Primeiro acesso:** sem última olhada gravada, conta só as vendas de hoje. Assim ninguém abre o sistema pela primeira vez com "238 vendas novas".

## Quem vê o quê
| Papel | Vê o cifrão | Conta quais vendas | Vê valores |
|---|---|---|---|
| Dono | Sim | Todas da loja | Sim |
| Gerente | Sim | Todas da loja | Sim |
| Caixa | Sim | Só as dos colegas, não as próprias | Não |

O M8 já define que o Início do caixa não mostra valores da loja. O cifrão segue a mesma regra.

## Comportamento

### Ícone
- Lucide `CircleDollarSign`, no mesmo tamanho e estilo do sino.
- Sem venda nova: cor normal da barra (`text-muted-foreground`), sem número.
- Com venda nova: ícone na cor de sucesso (`text-success`) e um selo com o número, em `bg-success` com texto claro. Acima de 99, mostra "99+".
- Rótulo para leitor de tela: "Vendas: 3 novas desde a última vez" ou "Vendas: nenhuma nova".
- Quando o número aumenta, o selo faz um pulso curto e único. Com "reduzir movimento" ligado no aparelho, não pulsa.
- O número nunca é o único sinal: o rótulo e a lista dizem a mesma coisa em texto.

### Ao clicar
Abre um menu flutuante, no mesmo padrão do sino (vidro, `w-[22rem]`):
- Título "Vendas de hoje" com o total do dia e a quantidade (dono e gerente). Para o caixa, só a quantidade de vendas dos colegas.
- As últimas 5 vendas, da mais recente para a mais antiga: número, valor (só dono e gerente), vendedor e horário em 24 h ("Venda nº 42 · R$ 189,90 · Ana · 14:32"). As que são novas ficam marcadas com um ponto verde.
- Cada venda leva para `/vendas/<id>`.
- No fim, o link "Ver todas as vendas", para `/vendas`.
- Sem venda hoje: "Nenhuma venda hoje ainda."
- Erro ao carregar: "Não foi possível carregar as vendas." com o botão "Tentar de novo".
- Carregando: três linhas de esqueleto.

Ao abrir o menu, a última olhada é gravada com o horário do servidor. O número zera e o ícone volta à cor normal. As vendas que eram novas continuam com o ponto verde enquanto o menu estiver aberto, para a pessoa ver quais chegaram.

### Atualização (opção 2)
- O número vem junto com o carregamento da página, como o sino.
- Enquanto a aba estiver visível, o navegador pergunta ao servidor a cada 60 segundos se chegou venda nova. A pergunta devolve só o número, sem a lista.
- Com a aba escondida ou o celular bloqueado, as perguntas param. Ao voltar para a aba, pergunta na hora.
- Se a pergunta falhar, o ícone mantém o último número e tenta de novo no próximo ciclo, sem mostrar erro na barra.
- A lista só é buscada quando a pessoa abre o menu.

### Celular
A barra fica com busca (lupa), cifrão, sino e conta. Os quatro cabem em telas a partir de 360 px. Abaixo disso, a busca continua só como ícone.

### Várias lojas
Conta e lista só as vendas da loja escolhida no momento. Ao trocar de loja, o número passa a ser o da nova loja.

## Banco de dados
- Tabela nova `public.vendas_vistas`: `tenant_id`, `loja_id`, `usuario_id`, `visto_em`. Chave primária `(loja_id, usuario_id)`. RLS ligada: cada pessoa lê e grava só a própria linha da loja atual.
- Função `public.vendas_novas()`: devolve `{ novas, desde }` para a pessoa e a loja da sessão. Leve, para ser chamada a cada minuto. Usa o índice de vendas por loja e data.
- Função `public.vendas_recentes()`: devolve o total e a quantidade do dia, e as últimas 5 vendas com número, valor, vendedor, horário e se é nova. Para o caixa, só as vendas dos colegas e sem valores.
- Função `public.marcar_vendas_vistas()`: grava `visto_em = now()` para a pessoa e a loja da sessão.
- As três funções exigem papel de membro da loja e tiram o `tenant_id` e o `loja_id` da sessão, nunca do navegador. Execução liberada só para `authenticated`.
- Conferir se existe índice em `vendas (loja_id, criada_em)`; se não houver, criar na mesma migração.
- Testes de banco: dono e gerente contam todas; caixa conta só as vendas dos colegas e não recebe valores; outra loja e outro tenant não aparecem; anônimo é barrado; venda cancelada não conta; primeiro acesso conta só hoje.

## Custo
Uma consulta curta por minuto por pessoa com a aba aberta. Numa loja com 3 a 5 pessoas, são até 300 consultas por hora no horário de pico, todas por índice. Não pesa no plano atual do Supabase nem da Vercel.

## Evolução
Para passar a tempo real depois, só a forma de atualizar muda: a pergunta a cada minuto dá lugar a uma assinatura do Supabase Realtime nas vendas da loja. Ícone, contagem, lista e tabela continuam os mesmos.

## Decisões (fechadas em 05/12/2026)
1. **Caixa:** vê o cifrão contando só as vendas dos colegas, sem valores. Não recebe aviso da própria venda.
2. **Intervalo da atualização:** 60 segundos.
3. **Primeiro acesso:** conta só as vendas de hoje.
4. **Lista:** as últimas 5 vendas, com o link para ver todas.
5. **Aviso no canto e som:** fora agora; decidir depois do piloto.
