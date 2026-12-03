# M5: Recibos

Versão: MVP, lançamento em 12/12/2026. Depende de `docs/01-design-sistema.md` (seção 6, E-mail), do M1 (remetente e e-mail de resposta da loja), do M4 (venda, cliente e consentimento) e do M9 (devolução).

Decisões fechadas em 03/12/2026 (lista no fim). Só o domínio de envio e o dono da conta da Resend continuam pendentes, e não travam a implementação.

## Objetivo
O cliente sair da loja com o recibo do jeito que preferir: impresso, por WhatsApp ou por e-mail, sem o caixa perder tempo. O recibo também é a porta de entrada da troca (M9).

## Escopo do MVP
- Recibo digital: uma página com o recibo, aberta por um link seguro, sem login.
- E-mail automático ao concluir a venda, quando o cliente tem e-mail e autorizou o envio.
- WhatsApp manual: o sistema monta a mensagem com o link e abre o WhatsApp do caixa; o caixa só aperta enviar.
- Reenvio pela tela da venda: imprimir de novo, enviar o e-mail de novo e mandar pelo WhatsApp.
- Recibo de troca (presente) e comprovante de devolução (M9) pelos mesmos canais.
- Registro de cada e-mail enviado, com o estado da entrega informado pela Resend.
- Link para o cliente parar de receber e-mails da loja.

Já existe e continua igual: o recibo impresso de 80 mm (M4) e o comprovante de devolução impresso (M9).

Fora do MVP:
- WhatsApp automático, que passa pela Aura (regra do produto), e nunca direto pela Zernio.
- NFC-e e DANFE (M10). O recibo diz "Não é documento fiscal".
- Domínio de e-mail próprio da loja (M12).
- E-mails de marketing, aniversário e recompra (M16).
- SMS.

## Conceitos
- **Recibo digital:** página com os mesmos dados do recibo impresso, num endereço com um código aleatório e longo. Quem tem o link vê o recibo; o código não se adivinha.
- **Consentimento:** o "aceita receber e-mail" marcado no cliente e registrado na venda (M4). Sem ele, o sistema não manda e-mail sozinho.
- **Envio:** cada e-mail que sai pela Resend, com destinatário, tipo, estado e o id da Resend.

## Regras de negócio

### Recibo digital
- Cada venda ganha um link na conclusão. A troca de presente e a devolução também ganham o seu.
- A página mostra: dados da loja (nome, endereço, telefone), número e data da venda, itens, descontos, total, pagamentos, troco, vendedor e o prazo de troca da loja.
- A página não mostra CPF, telefone nem e-mail do cliente. Mostra só o primeiro nome.
- Recibo de troca: só os itens de presente, sem valores (regra do M4).
- Venda cancelada: a página continua abrindo, com o aviso "Venda cancelada em dd/MM/yyyy".
- Venda com devolução: a página mostra os itens devolvidos e o comprovante.
- O link tem botão "Imprimir" e "Salvar em PDF" (pela impressão do navegador).
- Impressão pelo cliente: a página tem layout próprio para papel A4, diferente do 80 mm do balcão. Na tela do celular, o recibo fica em coluna estreita; ao imprimir ou salvar em PDF, fica centralizado na folha, com margens normais e sem os botões.
- A página não aparece em buscadores.

### E-mail
- Sai sozinho ao concluir a venda quando há cliente com e-mail e o consentimento está marcado na venda.
- O envio nunca trava a venda. Se a Resend falhar ou a chave não estiver configurada, a venda conclui, o e-mail fica como "não enviado" e a conclusão mostra o motivo.
- Remetente: nome da loja, pelo domínio de envio da Kynovia. Responder vai para o e-mail de resposta da loja (M1).
- Assunto: "Seu recibo da <loja> — venda 000123".
- Corpo: resumo da compra (itens, total, pagamento), o botão "Ver recibo" com o link, o prazo de troca, o contato da loja e o rodapé "Não é documento fiscal".
- Rodapé com "Não quero mais receber e-mails da <loja>": desmarca o consentimento do cliente e grava quando foi.
- Reenvio manual pela tela da venda: para o e-mail do cliente ou outro digitado na hora. Digitar outro e-mail não muda o cadastro.
- Cada envio grava tenant, loja, venda, destinatário, tipo, estado, id da Resend, erro e quem pediu.
- Os webhooks da Resend atualizam o estado: enviado, entregue, recusado, devolvido (bounce) ou marcado como spam. Um e-mail devolvido ou marcado como spam desmarca o consentimento do cliente.
- Limite mensal de e-mails por tenant, controlado pela Kynovia. Acima do limite, o sistema não envia e avisa o dono.
- Venda cancelada não gera e-mail.

### WhatsApp
- Botão "Enviar por WhatsApp" na conclusão da venda e na tela da venda.
- Abre o WhatsApp (aplicativo ou web) com o número do cliente e a mensagem pronta: "Olá, Maria! Obrigado pela compra na <loja>. Seu recibo: <link>".
- Sem cliente ou sem telefone: o caixa digita o número na hora. O número não fica gravado, a menos que o caixa cadastre o cliente.
- O sistema não sabe se a mensagem foi enviada; fica registrado só que o botão foi usado, por quem e quando.

### Impressão
- Continua como no M4 e no M9, pelo navegador, em 80 mm.
- O recibo impresso ganha um QR Code com o link do recibo digital, útil para a troca.

## Dados
- `recibos_links`: id, `tenant_id`, `loja_id`, tipo (venda, troca, devolução), venda, devolução, código (aleatório, 32 caracteres), criado em, expira em.
- `envios_email`: id, `tenant_id`, `loja_id`, tipo (recibo, troca, devolução, convite), venda, devolução, destinatário, estado, id da Resend, erro, pedido por, criado em, atualizado em.
- `envios_whatsapp`: id, `tenant_id`, `loja_id`, venda, devolução, quem, quando. Sem o número digitado.
- `clientes`: ganha "e-mail recusado em" (descadastro, bounce ou spam).
- `plataforma.limites_email`: limite mensal por tenant, definido pela Kynovia.
- A página pública lê por uma função do banco que recebe o código e devolve só os dados do recibo. O app nunca lê `recibos_links` pelo navegador sem login.
- A chave da Resend e o segredo do webhook ficam em variáveis de ambiente do servidor, nunca no navegador nem no repositório.
- O envio de convite (M1) passa a gravar em `envios_email` também.

## Permissões
| Ação | Dono | Gerente | Caixa | Sem login |
|---|---|---|---|---|
| Imprimir e enviar recibo na conclusão | Sim | Sim | Sim | Não |
| Reenviar pela tela da venda | Sim | Sim | Sim | Não |
| Enviar para outro e-mail digitado | Sim | Sim | Sim | Não |
| Ver os envios e o estado de cada um | Sim | Sim | Não | Não |
| Abrir o recibo digital pelo link | — | — | — | Sim |
| Parar de receber e-mails pelo link | — | — | — | Sim |

## Telas
1. **PDV, conclusão:** número, troco e as ações: "Imprimir", "Enviar por WhatsApp" e o estado do e-mail ("Recibo enviado para m***@gmail.com", "Cliente sem e-mail" ou "Não enviado: <motivo>", com "Tentar de novo").
2. **Vendas › venda:** seção "Recibo", com as mesmas ações, o envio para outro e-mail e o histórico de envios (dono e gerente).
3. **Recibo digital** (`/r/<código>`): página pública, simples, com a marca da loja e o botão "Imprimir".
4. **Descadastro** (`/r/<código>/sair`): confirmação em uma tela, sem login.
5. **Trocas (M9), conclusão:** comprovante de devolução por impressão, WhatsApp e e-mail.

## Estados de tela
- Envio em andamento: botão com "Enviando…", sem envio duplo.
- E-mail não configurado (sem chave da Resend): "O e-mail da loja ainda não está ligado. Use a impressão ou o WhatsApp."
- Limite do mês atingido: aviso ao dono e "Não enviado: limite do mês".
- Link inválido ou expirado: "Recibo não encontrado. Peça um novo à loja."
- Erro: mensagem e botão de tentar de novo.
- Sem permissão: caixa tentando ver o histórico de envios.

## Critérios de aceite
- [ ] Venda com cliente que tem e-mail e consentimento: o e-mail sai sozinho e fica registrado com o id da Resend.
- [ ] Venda sem consentimento ou sem e-mail: nada é enviado sozinho.
- [ ] Falha da Resend não impede a venda; a conclusão mostra "Não enviado" e permite tentar de novo.
- [ ] Webhook de entrega muda o estado para "entregue"; bounce desmarca o consentimento do cliente.
- [ ] Webhook com assinatura inválida é recusado.
- [ ] O link do recibo abre sem login e não mostra CPF, telefone nem e-mail.
- [ ] Um código inventado não abre recibo nenhum.
- [ ] Imprimir o link pelo celular ou computador sai em uma folha A4, sem botões, e o "Salvar em PDF" usa o mesmo layout.
- [ ] Venda cancelada mostra o aviso no link e não gera e-mail.
- [ ] O botão de WhatsApp abre a conversa com o número do cliente e a mensagem com o link.
- [ ] O descadastro pelo link desmarca o consentimento; o próximo recibo não sai sozinho.
- [ ] Acima do limite mensal, o envio é recusado e o dono é avisado.
- [ ] Usuário de um tenant não lê envios nem links de outro, testado no banco com RLS.
- [ ] A chave da Resend não aparece em nenhum arquivo enviado ao navegador.

## Dependências externas
- Conta da Resend da Kynovia, com o domínio de envio verificado (registros DNS). Ainda falta decidir quem cria a conta e guarda a chave, e qual domínio usar (decisão aberta no `01-design-sistema.md`).
- Sem a Resend pronta, o M5 funciona com impressão, WhatsApp e o recibo digital. O e-mail liga quando a chave entrar nas variáveis da Vercel, sem mudar código.
- Para ligar o e-mail na Vercel: `RESEND_API_KEY`, `RESEND_FROM` (endereço do subdomínio de envio) e, para o estado de entrega, `RESEND_WEBHOOK_SECRET` (o `whsec_…` do webhook) e `SUPABASE_SECRET_KEY`. Na Resend, o webhook aponta para `<site>/api/resend/webhook`, com os eventos de envio, entrega, atraso, falha, bounce e spam.
- A mesma conta pode ser o SMTP do Supabase Auth no homolog e na produção, para confirmação de conta, recuperação de senha e convites chegarem a quem é de fora.

## Decisões fechadas (03/12/2026)

1. **Recibo digital por link.** Sim. O WhatsApp e o e-mail mandam um link para a página do recibo, em vez do recibo no corpo da mensagem.
2. **Validade do link.** 1 ano. Depois disso, o link mostra "Recibo não encontrado. Peça um novo à loja."
3. **E-mail automático.** Sai sozinho na conclusão quando há e-mail e consentimento. O reenvio manual continua na tela da venda.
4. **WhatsApp sem cliente cadastrado.** O caixa digita o número na hora, e o número não é gravado. Só fica gravado se o caixa usar o cadastro rápido de cliente.
5. **QR Code no recibo impresso.** Sim, com o link do recibo digital.
6. **Descadastro e bounce.** O link "Não quero mais receber", o bounce e a marcação de spam desmarcam o consentimento do cliente e gravam a data.
7. **Limite mensal de e-mails por tenant.** 2.000 por mês no piloto, mudado pela Kynovia no banco.
8. **Remetente e domínio de envio.** Um subdomínio só para envio (`envio.<domínio da Kynovia>`), com remetente "<nome da loja> <recibos@envio.…>" e resposta para o e-mail da loja. Pendente com o usuário: qual domínio e quem cria a conta da Resend e guarda a chave. O código lê o remetente e a chave das variáveis de ambiente (`RESEND_FROM`, `RESEND_API_KEY` e o segredo do webhook), então a escolha não muda o código.
9. **Venda cancelada.** Sem e-mail de cancelamento. O link do recibo passa a mostrar "Venda cancelada em dd/MM/yyyy".
