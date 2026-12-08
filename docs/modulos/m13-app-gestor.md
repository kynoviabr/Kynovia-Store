# M13: App do gestor (Kynovia Loja Gestor)

Versão: especificação de 06/12/2026, com as decisões fechadas no mesmo dia. Entrega na fase 1 (15/12/2026). Substitui o "M13 Alerta de venda" do mapa de módulos e amplia o escopo dele. Depende de `docs/01-design-sistema.md`, do M4 (PDV e caixa), do M8 (painel, central de atenção e aviso de vendas) e do M6 (vendedores).

## Objetivo
O dono e o gerente não ficam na loja. Eles precisam saber, pelo celular, que uma venda aconteceu e como está o dia, sem abrir o sistema completo. O app do gestor serve só para acompanhar: ele mostra, avisa e leva ao sistema completo quando é preciso fazer alguma coisa.

## Escopo
- App instalável pelo navegador (PWA), com nome e ícone próprios, separado do sistema da loja.
- Quatro telas: Hoje, Vendas, Avisos e Resumo.
- Notificações no celular, mesmo com o app fechado: venda concluída, venda cancelada, fechamento do caixa, desconto acima do limite e resumo do dia.
- Preferências de aviso por pessoa.
- Tela de instalação com passo a passo para iPhone e Android.

Fora do escopo:
- Qualquer ação que altere dados: vender, cancelar, editar, receber fiado, abrir ou fechar caixa. O app é só leitura.
- Cadastros, estoque, compras, despesas, DRE, configurações e relatórios completos. Ficam no sistema completo.
- Telefone, CPF e e-mail do cliente. O app mostra só o primeiro nome.
- Uso sem internet. Sem conexão, o app mostra "Sem conexão" e quando foi a última atualização.
- App nas lojas da Apple e do Google.

## Nome
"Kynovia Loja Gestor". O nome fica num só lugar no código (manifesto do app e uma constante dos textos), então dá para trocar depois. Quem já instalou continua vendo o nome antigo no ícone até reinstalar no iPhone, ou até o Android atualizar o app, o que pode levar alguns dias. Por isso, é melhor trocar antes de os donos instalarem.

## Marca da loja
O app usa o logo e as cores de cada loja: barra do app, botões, ícone na tela do celular, cor da barra do celular e ícone dos avisos. O dono escolhe a cor principal e a de destaque em Configurações › Dados da loja, com prévia; o logo é o mesmo dos dados da loja. Sem cores salvas, o app usa o visual da Kynovia. O manifesto e o ícone recebem o id da loja no endereço e leem só nome, logo e cores (`marca_loja`, só do servidor).

## Quem usa
| Papel | Entra no app | Recebe notificações |
|---|---|---|
| Dono | Sim | Sim |
| Gerente | Sim | Sim |
| Caixa | Não: vê "Este app é para dono e gerente" e o link para o sistema | Não |

O app mostra a loja da sessão, como o resto do sistema (ainda não há troca de loja). As notificações chegam de todas as lojas onde a pessoa é dono ou gerente, com o nome da loja no aviso quando são várias.

Mudança de papel ou remoção vale no próximo acesso, como no resto do sistema. Uma pessoa removida da loja deixa de receber notificações na mesma hora, porque o servidor confere o papel antes de cada envio.

## Telas
O app abre em `/gestor`, com uma barra de 4 abas na parte de baixo e sem o menu do sistema. Cada tela segue o padrão de estados (carregando, vazio, erro com "Tentar de novo" e sem permissão) e as superfícies sólidas das telas operacionais. Valores em R$, datas em dd/MM/yyyy e horas em 24 h.

### Hoje
- Total vendido, quantidade de vendas e ticket médio do dia.
- Comparação com o mesmo dia da semana passada até o mesmo horário ("+12% que sábado passado até 15:40").
- Caixa: aberto desde 08:02 por Ana, ou fechado. Com o caixa aberto, o valor esperado na gaveta.
- Quanto entrou em cada forma de pagamento.
- As 3 últimas vendas, com o link "Ver todas" para a aba Vendas.
- Atualiza a cada minuto com o app aberto, ao voltar para o app e ao puxar a tela para baixo.

### Vendas
- Vendas do dia, da mais recente para a mais antiga: número, hora, valor, vendedor, forma de pagamento e situação (concluída ou cancelada).
- Escolha do dia para ver outro dia.
- Detalhe da venda: itens com quantidade, preço e desconto; pagamento; vendedor; quem registrou; primeiro nome do cliente; se foi liberado desconto acima do limite, por quem. Sem botões de ação.

### Avisos
- Os mesmos itens do sino do sistema (M8): estoque baixo, fiado vencido, caixa com diferença.
- Histórico das notificações recebidas nos últimos 30 dias. Tocar em um item abre a venda ou o caixa.

### Resumo
- Semana e mês: total, quantidade, ticket médio e comparação com o período anterior.
- Vendas por vendedor no período.
- Últimos 10 fechamentos de caixa, com esperado, contado e diferença destacada.
- No fim, os links "Abrir o sistema completo" e "Preferências de aviso".

## Notificações
| Aviso | Começa | Texto | Ao tocar |
|---|---|---|---|
| Venda concluída | Ligado | "Venda nº 42 · R$ 189,90 · Ana" | Detalhe da venda |
| Venda cancelada | Ligado | "Venda nº 40 cancelada por Bruno · R$ 59,90" | Detalhe da venda |
| Fechamento do caixa | Ligado | "Caixa fechado · R$ 1.240,00 · diferença −R$ 10,00" | Resumo, no fechamento |
| Desconto acima do limite | Desligado | "Desconto de 25% liberado na venda nº 43 por Carla" | Detalhe da venda |
| Resumo do dia, às 20 h | Desligado | "Hoje: R$ 2.180,00 em 14 vendas" | Hoje |

- Com várias lojas, o texto começa com o nome da loja.
- O título da notificação é "Kynovia Loja Gestor".
- "Esconder valores na tela bloqueada": desligada no começo. Ligada, o texto fica "Nova venda nº 42" e os valores só aparecem dentro do app.
- Preferências por pessoa e por aparelho: cada aviso liga e desliga, e há o botão "Enviar aviso de teste".
- Sem horário de silêncio nesta fase; cada pessoa usa o modo silencioso do celular.

### Instalação e permissão
- Ao entrar no app pelo navegador, um cartão "Instale o app" com o passo a passo:
  - iPhone: Safari → Compartilhar → Adicionar à Tela de Início. Os avisos exigem iOS 16.4 ou mais novo e o app instalado.
  - Android: Chrome → menu → Instalar app.
- Depois de instalado, o botão "Ligar avisos" pede a permissão do celular. Nunca pede sozinho ao abrir.
- Se a permissão foi negada: "Os avisos estão bloqueados neste celular. Libere nas configurações do aparelho." com o passo a passo.

## Segurança e dados
- Mesmo login do sistema. Sessão longa no celular, com "Sair" no topo.
- Toda leitura passa pelo banco com RLS e confere o papel de dono ou gerente. A tela sem permissão nunca substitui a regra no banco.
- O conteúdo das notificações passa pelo serviço de avisos do navegador (Apple, Google ou Mozilla). Por isso ele leva só o necessário: número da venda, valor, primeiro nome do vendedor e nome da loja. Nada do cliente.
- Chaves das notificações (VAPID) só nas variáveis da Vercel: `GESTOR_PUSH_PUBLIC_KEY` (pode ir ao navegador), `GESTOR_PUSH_PRIVATE_KEY` e `GESTOR_PUSH_CONTATO` (só no servidor). Gerar com `npx web-push generate-vapid-keys`. Sem as chaves, o app funciona sem notificações. O resumo das 20 h também precisa de `CRON_SECRET`.
- Nada de dados da loja ou do cliente no localStorage. O app guarda no aparelho só a tela em cache para abrir rápido.

## Como funciona por dentro
- PWA com manifesto próprio (`start_url` e `scope` em `/gestor`) e um service worker que só recebe notificações e abre a tela certa ao tocar. Sem cache de dados.
- Notificações por Web Push padrão, sem serviço pago.
- Envio: logo depois de o banco gravar a venda, o cancelamento ou o fechamento, o servidor manda os avisos em segundo plano (`after` do Next.js). O PDV nunca espera pelo envio. Uma falha de envio não afeta a venda.
- Também cobre as vendas que vêm da Vitrine (M4) e a finalização de vendas esperando.
- Inscrição vencida ou recusada pelo serviço do navegador (410 ou 404): o servidor apaga a inscrição.
- Resumo do dia às 20 h: um agendamento na Vercel (Schedules, em `vercel.json`) que chama `GET /api/gestor/resumo-do-dia`, protegida pelo segredo `CRON_SECRET`. Uma entrega repetida no mesmo dia não manda o resumo de novo.
- As telas reaproveitam as consultas que já existem: painel (M8), aviso de vendas (cifrão), central de atenção (sino), relatórios e detalhe da venda.

## Banco de dados
- `public.gestor_inscricoes`: `id`, `tenant_id`, `usuario_id`, `endpoint` (único), `p256dh`, `auth`, `aparelho` (texto curto, ex.: "iPhone"), `criada_em`, `ultimo_envio_em`. RLS: cada pessoa lê e apaga só as suas. Escrita por função do banco.
- `public.gestor_preferencias`: `usuario_id`, `tenant_id`, `venda`, `cancelamento`, `fechamento`, `desconto`, `resumo_dia`, `esconder_valores`. RLS: cada um lê a sua.
- `public.gestor_avisos`: histórico dos avisos enviados por pessoa (tipo, loja, referência, texto, quando), guardado por 30 dias, para a aba Avisos.
- Funções:
  - `inscrever_gestor(p jsonb)`, `remover_inscricao_gestor(p_endpoint text)`, `preferencias_gestor()`, `salvar_preferencias_gestor(p jsonb)` e `inscricoes_teste_gestor()`: dono e gerente;
  - telas: `gestor_hoje()`, `gestor_vendas(p_dia date)`, `gestor_venda(p_id uuid)` e `gestor_resumo()`: dono e gerente;
  - `dados_aviso_gestor(p_tipo text, p_ref uuid)`: só o servidor (service_role); devolve os dados do aviso e as inscrições de donos e gerentes ativos da loja com o aviso ligado, menos quem fez a ação;
  - `lojas_resumo_gestor()`, `registrar_avisos_gestor(p jsonb)` e `apagar_inscricao_gestor(p_endpoint text)`: só o servidor.
- Para o caixa e para anônimo: sem acesso a nenhuma delas.
- Testes de banco: caixa barrado; uma pessoa não vê a inscrição de outra; removido da loja some dos destinatários; preferência desligada tira o destinatário; outra loja e outro tenant isolados; anônimo barrado.

## Critérios de aceite
- [ ] Dono e gerente instalam o app no iPhone e no Android e ele abre direto em Hoje, sem o menu do sistema.
- [ ] O caixa não entra no app.
- [ ] Venda concluída no PDV gera notificação no celular do dono e do gerente em até 30 segundos, com o app fechado.
- [ ] Tocar na notificação abre o detalhe da venda.
- [ ] Cancelamento e fechamento do caixa geram os avisos certos; o desconto e o resumo do dia só com a preferência ligada.
- [ ] "Esconder valores" tira os valores da notificação.
- [ ] Pessoa removida da loja para de receber avisos.
- [ ] Nenhuma tela do app permite alterar dados.
- [ ] Sem as chaves de notificação, o app abre e mostra os dados normalmente.
- [ ] O PDV não fica mais lento com os avisos (a venda conclui no mesmo tempo de antes).

## Decisões (fechadas em 06/12/2026)
1. **Nome:** "Kynovia Loja Gestor". Pode ser trocado depois, de preferência antes de os donos instalarem.
2. **Somente leitura:** nenhuma ação pelo app.
3. **Quem recebe:** dono e gerente.
4. **Prazo:** tudo na fase 1, em 15/12/2026.
5. **Valores na notificação:** aparecem por padrão, com a opção "Esconder valores na tela bloqueada".
6. **Avisos que começam ligados:** venda concluída, venda cancelada e fechamento do caixa. Desconto acima do limite e resumo do dia começam desligados.
