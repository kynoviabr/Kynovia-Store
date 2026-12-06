# M19: Conexão com a Aura IA (WhatsApp automático)

Versão: especificação de 05/12/2026, com as decisões fechadas no mesmo dia. Depende de `docs/01-design-sistema.md` (regra: WhatsApp automático sempre pela Aura, nunca direto pela Zernio), do M5 (recibos e `envios_whatsapp`), do M4 (PDV e fiado) e da API da Aura (`Aura-IA/docs/API.md` e `docs/ARQUITETURA.md`, repositório `kynoviabr/Aura-IA`). Substitui o item B-05 do backlog.

## Objetivo
Ligar o Kynovia Store à Aura IA, a plataforma de WhatsApp e IA da Kynovia, para que a loja mande mensagens pelo próprio número de WhatsApp sem o caixa precisar abrir o celular. A primeira mensagem automática é o recibo da venda. Lembrete de fiado, pós-venda e atendimento com IA vêm depois, sobre a mesma base.

O Kynovia Store não fala com a Zernio nem com a Meta. Ele fala só com a API da Aura. A Aura cuida do número, dos modelos aprovados, da regra das 24 horas, das conversas e da IA. O Kynovia Store cuida da loja, dos clientes, das vendas e do consentimento.

## Fases
| Fase | Entrega | Para a loja |
|---|---|---|
| **A. Base e recibo** (esta especificação) | Loja cadastrada na Aura, número conectado, consentimento do cliente, recibo automático, avisos da Aura de volta | Recibo chega no WhatsApp do cliente sozinho, pelo número da loja |
| B. Lembretes | Lembrete de fiado antes e depois do vencimento, mensagem de pós-venda | Menos cobrança manual e mais recompra |
| C. Conversas e IA | Tela de conversas no Kynovia Store, copiloto com catálogo e estoque da loja, modo automático | Atender o cliente pelo sistema, com sugestão de resposta |

B e C terão especificações próprias. Esta especificação deixa a estrutura pronta para elas.

## Escopo da fase A
- Configurações > WhatsApp: conectar o número da loja, ver a situação e ligar ou desligar o recibo automático.
- Consentimento do cliente para receber mensagens da loja pelo WhatsApp, separado do consentimento de e-mail.
- Recibo automático ao concluir a venda, por modelo aprovado pela Meta.
- Registro de cada envio com a situação (enviado, entregue, lido, falhou) e o motivo da falha.
- Endereço que recebe os avisos da Aura (situação das mensagens, contato novo e pedido para sair).
- O botão manual "Enviar por WhatsApp" do M5 continua igual, para quem não conectou o número ou não deu consentimento.

Fora da fase A:
- Lembrete de fiado e pós-venda (fase B).
- Ver e responder conversas pelo sistema, copiloto e IA automática (fase C).
- Desconectar o número pela tela da loja. Por enquanto é pedido à Kynovia, que desconecta pelo Console da Aura.

## Conceitos
- **Empresa na Aura (workspace):** cada loja do Kynovia Store é uma empresa na Aura, com `external_id` = `loja_id`. Um número de WhatsApp por loja. Quando vier o M14 (multilojas), cada filial conecta o seu.
- **Canal:** o número de WhatsApp da loja conectado pela Aura. Situações: desligado, conectando, conectado, com problema.
- **Modelo:** mensagem com texto aprovado pela Meta, obrigatória para a loja falar primeiro com o cliente. O recibo é um modelo.
- **Consentimento de WhatsApp:** o cliente disse que aceita receber recibo e avisos da loja pelo WhatsApp. Fica gravado com data. Sem ele, nada sai de forma automática.
- **Pedido para sair:** o cliente responde "SAIR" (ou "PARAR", "CANCELAR") e deixa de receber mensagens automáticas da loja.

## Quem vê o quê
| Ação | Dono | Gerente | Caixa |
|---|---|---|---|
| Conectar o número da loja | Sim | Não | Não |
| Ver a situação do WhatsApp | Sim | Sim | Não |
| Ligar ou desligar o recibo automático | Sim | Sim | Não |
| Marcar o consentimento do cliente no PDV e no cadastro | Sim | Sim | Sim |
| Ver a situação do envio na tela da venda | Sim | Sim | Só nas vendas que ele vê hoje |

## Comportamento

### Configurações > WhatsApp
Nova seção em Configurações, no padrão de superfície sólida das telas operacionais.

- **Desligado:** texto curto explicando o que muda ("O recibo chega no WhatsApp do cliente pelo número da loja, sem o caixa abrir o celular") e o botão "Conectar o WhatsApp da loja" (só o dono). O gerente vê "Peça ao dono da loja para conectar".
- **Conectando:** o sistema pede à Aura o link de conexão e abre a página da Meta. Ao voltar, a página `/configuracoes/whatsapp/retorno` conclui a conexão com a Aura e mostra o resultado. Se a pessoa fechar no meio, a seção mostra "Conexão não concluída" com "Tentar de novo".
- **Conectado:** número da loja, situação dos modelos ("Recibo: aprovado", "Em análise pela Meta, até 24 h" ou "Recusado") e a chave "Enviar recibo automático", desligada no começo. A chave só fica disponível com o modelo de recibo aprovado.
- **Com problema:** a Aura fora do ar ou o número desconectado. Mensagem simples e "Tentar de novo". O PDV continua normal, com o envio manual.
- **Aura não configurada no servidor** (sem as variáveis): a seção mostra "O WhatsApp automático ainda não está disponível. Fale com a Kynovia." Mesmo padrão do e-mail sem a chave da Resend.

Carregando, vazio, erro com nova tentativa e sem permissão, como em toda tela.

### Consentimento
- No PDV, ao escolher o cliente, e no cadastro do cliente: caixa "Aceita receber recibo e avisos da loja pelo WhatsApp", desmarcada no começo. Só aparece com telefone preenchido.
- Fica gravado `aceita_whatsapp` e `aceita_whatsapp_em`. Desmarcar grava `whatsapp_recusado_em`.
- O pedido para sair vindo do cliente desmarca o consentimento na hora, e a tela do cliente mostra "Pediu para não receber mensagens em 05/12/2026".

### Recibo automático
- Ao concluir a venda, se a loja tem o número conectado, o recibo automático ligado, o modelo aprovado e o cliente tem telefone e consentimento, o servidor pede à Aura o envio do modelo de recibo com nome do cliente, nome da loja e link do recibo (o mesmo link do M5).
- O envio não segura o PDV: a venda conclui primeiro, o pedido à Aura vem depois. Se a Aura demorar ou falhar, a venda já está feita.
- Na conclusão da venda aparece o estado, no mesmo lugar do e-mail: "Recibo enviado pelo WhatsApp para (11) 9****-1234", "Cliente não aceitou WhatsApp", "WhatsApp da loja não conectado" ou "Não enviado: <motivo>" com "Tentar de novo".
- A tela da venda mostra o histórico: manual ou automático, quem, quando e a situação (enviado, entregue, lido, falhou).
- Trocas (M9): o comprovante de devolução segue manual nesta fase.

### Avisos da Aura
- Endereço novo `/api/aura/webhook`, no mesmo padrão do webhook da Resend: confere a assinatura `X-Aura-Signature` (HMAC-SHA256 do corpo com o segredo) e recusa o que não bater.
- Cada aviso tem um `id`; o sistema guarda os já processados e ignora repetição. Como a Aura não manda horário assinado nesses avisos, a proteção contra repetição é pelo `id`.
- `message.status`: atualiza a situação do envio.
- `contact.created`: procura o cliente da loja pelo telefone. Se achar, avisa a Aura quem é (`PATCH /v1/contacts/:id` com tipo `cliente` e o id). Se não achar, não cria cliente: a loja não quer cadastro automático.
- `message.received`: nesta fase, só olha se é pedido para sair. O texto da mensagem não é gravado no Kynovia Store.
- Erro do banco: responde 500 e a Aura tenta de novo mais tarde.

### API padrão do produto (Aura pede ao Kynovia Store)
Na fase A, o Kynovia Store responde 501 (não oferece) a todos os pedidos da Aura. Catálogo, dados da loja e estoque ficam para a fase C, quando o copiloto entrar. Agenda não se aplica a perfumaria.

## Segurança e dados
- Chave da Aura, segredo dos avisos e endereço da API só no servidor, nas variáveis da Vercel: `AURA_API_URL`, `AURA_API_KEY`, `AURA_WEBHOOK_SECRET`. Nunca com `NEXT_PUBLIC_`. Valores diferentes em homologação e produção, cada ambiente ligado à Aura correspondente.
- Todos os pedidos à Aura saem do servidor (ações do servidor e rotas), depois de conferir o papel da pessoa. O `loja_id` enviado vem da sessão, nunca do navegador.
- O sistema não guarda o texto das mensagens nem conversas. Guarda só o que precisa para mostrar a situação do envio.
- O telefone digitado na hora para cliente sem cadastro (regra do M5) não é gravado e não recebe envio automático.
- LGPD: consentimento com data, saída a pedido do cliente, e o envio automático só para quem aceitou.

## Banco de dados
- `public.whatsapp_lojas`: `tenant_id`, `loja_id` (chave), `situacao` (desligado, conectando, conectado, problema), `numero_exibicao`, `recibo_automatico` (boolean, falso no começo), `conectado_em`, `conectado_por`, `atualizado_em`. RLS: dono e gerente leem a da loja atual. Escrita só por função do banco.
- `public.clientes`: colunas novas `aceita_whatsapp` (falso no começo), `aceita_whatsapp_em`, `whatsapp_recusado_em`. A função de salvar cliente do PDV passa a aceitar `aceita_whatsapp`.
- `public.envios_whatsapp` (já existe, do M5): colunas novas `origem` (manual ou aura, padrão manual), `situacao` (pedido, enviado, entregue, lido, falhou), `aura_mensagem_id`, `erro`, `atualizado_em`. As linhas antigas ficam como manuais.
- `public.aura_eventos`: `id` do aviso (chave), `tipo`, `recebido_em`. Só o servidor grava. Limpeza dos eventos com mais de 30 dias.
- Funções: `salvar_whatsapp_loja` (dono, após conectar), `definir_recibo_automatico` (dono e gerente), `registrar_envio_aura` e `webhook_aura` (só o servidor, sem execução para `anon` e `authenticated`), `recusar_whatsapp_cliente` (pedido para sair).
- Migração nova; nenhuma migração aplicada é alterada.
- Testes de banco: isolamento por loja e por tenant, caixa sem acesso à configuração, consentimento gravado com data, pedido para sair, aviso repetido ignorado, anônimo barrado.

## O que precisa mudar na Aura
1. **Cadastrar o Kynovia Store como aplicação** no Console da Aura (homologação), com a chave do produto, o `webhook_url` (`https://kynovia-store.vercel.app/api/aura/webhook` em homologação) e o `api_base_url`. Feito pela Kynovia no Console.
2. **Modelos por produto.** Hoje os modelos padrão da Aura são de clínica (agendamento e lembrete de horário) e valem para todas as empresas. O Kynovia Store precisa dos seus, categoria utilidade, em português:
   - `loja_recibo`: "Olá {{1}}, obrigado pela compra na {{2}}! Seu recibo está aqui: {{3}}"
   - Fase B: `loja_lembrete_fiado` e `loja_pos_venda`.
   Isso é uma mudança no repositório da Aura (modelos padrão escolhidos pelo produto da empresa), com especificação lá.
3. **Produção da Aura.** O projeto de produção da Aura ainda não existe. O Kynovia Store só liga o WhatsApp automático na produção depois disso.
4. **Desconectar pela API** (opcional): hoje só pelo Console.

## Custo
- A Meta cobra por modelo enviado (categoria utilidade). A Zernio cobra por número conectado. Os créditos da Aura são só para a IA, que não entra na fase A.
- Quem paga e como entra no plano da loja é decisão aberta (ver abaixo).

## Critérios de aceite
- [ ] O dono conecta o número pela tela e vê "Conectado" com o número da loja.
- [ ] O gerente vê a situação e liga o recibo automático, mas não conecta.
- [ ] O caixa marca o consentimento no PDV; a data fica gravada.
- [ ] Venda com cliente que aceitou: o recibo chega no WhatsApp e a tela mostra enviado, depois entregue e lido.
- [ ] Venda com cliente que não aceitou: nada sai, e a tela diz o motivo.
- [ ] Aura fora do ar: a venda conclui normal e a tela mostra "Não enviado" com "Tentar de novo".
- [ ] Cliente responde "SAIR": o consentimento cai e o próximo recibo não sai.
- [ ] Aviso com assinatura errada é recusado; aviso repetido é ignorado.
- [ ] Nenhuma chave da Aura aparece no navegador.

## Decisões (fechadas em 05/12/2026)
1. **Quando ligar:** a fase A é construída agora em homologação, ligada à Aura de homologação. Liga na loja piloto só depois do lançamento de 12/12, com o PDV estável e a produção da Aura criada.
2. **Um número por loja:** `external_id` = `loja_id`, pronto para o multilojas.
3. **Primeira mensagem automática:** o recibo. Fiado e pós-venda ficam para a fase B.
4. **Consentimento:** pergunta própria para WhatsApp, separada do e-mail, desmarcada no começo.
5. **Recibo automático começa desligado:** a loja liga a chave depois de ver o modelo aprovado e testar com o próprio número.
6. **Contato novo pela Aura:** liga ao cliente só quando o telefone já existe na loja, sem criar cadastro automático.
7. **Custo da Meta e da Zernio:** incluído no plano durante o piloto. O preço do "WhatsApp integrado" é decidido depois, junto com a Aura.
8. **Modelos de varejo na Aura:** a mudança de modelos por produto é feita no repositório da Aura antes de começar a fase A aqui, porque o recibo depende dela.
