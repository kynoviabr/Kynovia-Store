# Backlog do Kynovia Store

Itens que ficam para depois do lançamento de 12/12/2026, com a decisão pendente e a referência de quem decide. Cada item vira especificação própria em `docs/modulos/` quando entrar em uma versão.

## V1 (janeiro a fevereiro de 2027)

### B-01 Emissão fiscal de NFC-e e NF-e
**Pré-requisito:** CNPJ ativo da loja, certificado digital A1 e cadastro na SEFAZ do estado.

**Decisão pendente:** emissão própria ou por API de terceiros. Recomendação atual: API de terceiros, com uma camada de emissão própria no Kynovia Store, para trocar de fornecedor sem refazer o PDV.

**Finalistas (pesquisa de 02/12/2026):** Brasil NFe e Notaas. A escolha sai de um teste prático em homologação, que as duas oferecem de graça.

**Comparativo (dados dos sites dos fornecedores em 02/12/2026, a confirmar antes de contratar):**

| | Brasil NFe | Notaas | Spedy | Focus NFe |
|---|---|---|---|---|
| Cobrança | R$ 49,90 por mês por CNPJ, notas ilimitadas | Plano mensal com franquia de notas dividida entre os CNPJs | Plano anual com volume de notas | Plano mensal com franquia e limite de CNPJs |
| Planos | NF-e e NFC-e: R$ 49,90/mês. NFS-e: R$ 99,90/mês. Cada serviço por CNPJ | Free: R$ 0, 20 notas, 1 CNPJ. Dev: R$ 99, 500 notas, 3 CNPJs. SaaS Pro: R$ 249, 2.000 notas, CNPJs ilimitados, R$ 0,15 por nota extra. Enterprise: R$ 749, 10.000 notas, R$ 0,09 por nota extra | Essencial: R$ 890/ano, 1.800 notas. Avançado: R$ 1.890/ano, 7.200 notas. Profissional: R$ 2.490/ano, 24.000 notas | Solo: R$ 94,90, 1 CNPJ, 100 notas. Start: R$ 119,90, 3 CNPJs, 300 notas, R$ 39,90 por CNPJ extra. Growth: R$ 572, CNPJs ilimitados, 4.000 notas (preços citados por comparativo da Notaas) |
| NFC-e no caixa | Síncrona: devolve número, chave e PDF do cupom na resposta | Assíncrona: responde "na fila" e o resultado vem por webhook ou consulta | Assíncrona | Não confirmado |
| Contingência da NFC-e | Automática se a SEFAZ cair. Sem internet na loja, usa um programa local ("Agente") | Citada no blog (tpEmis 9), não confirmada na documentação | Não encontrada | Citada na página do produto |
| Várias lojas numa conta | Sim. Cria empresa por API e recebe um token por CNPJ | Sim, feita para isso (Org API, white-label) | Sim. A empresa titular cria as demais. Não diz se o volume é dividido entre elas | Sim, nos planos com mais CNPJs |
| Ambiente de teste | Homologação grátis, sem cartão | Homologação grátis para até 5 CNPJs, e 20 notas reais por mês no Free | Conta separada no "Plano Desenvolvedor", exige certificado A1 | 30 dias grátis |
| NFS-e | Sim, 3.834 prefeituras pela API nacional | Sim, nacional e cerca de 4.800 cidades | Sim, nacional e municípios integrados | Sim, mais de 4.000 prefeituras |
| Notas recebidas | Sim, com manifestação automática | Não encontrado | Sim, em plano com notas recebidas | Sim |
| Idempotência | Identificador interno único por nota | Header Idempotency-Key | Campo de identificação da transação | Não confirmado |
| Bibliotecas | Node.js, PHP, Python e .NET | Node.js, PHP, Python e Go | Não citadas | Não citadas |
| Pontos de atenção | Sem plano de revenda publicado. Limite de 60 pedidos por minuto por empresa | Documentação com contradições (código de resposta, lote, SLA, razão social). Suporte só em dias úteis | Preço por CNPJ e divisão do volume não publicados | Preço cresce com o número de CNPJs nos planos menores |

**Custo mensal estimado (NFC-e):**

| Cenário | Brasil NFe | Notaas |
|---|---|---|
| Loja piloto, cerca de 500 notas | R$ 49,90 | R$ 99 (Dev) |
| 10 lojas pequenas, 100 notas cada | R$ 499 | R$ 249 (SaaS Pro) |
| 10 lojas, 500 notas cada | R$ 499 | R$ 699 (SaaS Pro) ou R$ 749 (Enterprise) |
| 30 lojas, 500 notas cada | R$ 1.497 | Cerca de R$ 1.200 (Enterprise) |

Leitura: a Brasil NFe é melhor no caixa e mais barata com poucas lojas de volume médio. A Notaas fica mais barata com muitas lojas pequenas ou muitas lojas no Enterprise. Spedy e Focus NFe ficam como reserva.

**Fontes:** https://www.brasilnfe.com.br/docs, https://www.brasilnfe.com.br/#precos, https://docs.notaas.com.br, https://www.notaas.com.br/#pricing, https://www.notaas.com.br/blog/post/comparativo-apis-emissao-nfe-nfse-nfce/ (texto da própria Notaas), https://docs.spedy.com.br, https://spedy.com.br/precos.

**Outras opções avaliadas antes:** NFE.io (plano base de NFC-e a R$ 220 por mês), Asaas (NFS-e a R$ 0,49 por nota, NFC-e por API não confirmada) e Mercado Pago (emissor próprio, mas a nota fica fora do Kynovia Store).

**Tarefas:**
- [ ] Teste prático em homologação com Brasil NFe e Notaas: emitir uma NFC-e e medir o tempo até o cupom sair, cancelar e simular a SEFAZ fora do ar.
- [ ] Perguntar à Brasil NFe se há preço para software house com várias lojas e como funciona o Agente da NFC-e sem internet.
- [ ] Perguntar à Notaas se a contingência offline da NFC-e está disponível e qual é o tempo médio até a autorização.
- [ ] Confirmar com o contador: certificado A1, CSC, ICMS e ST de perfumaria, regime tributário.
- [ ] Definir a camada de emissão: interface única, fila de envio e contingência.
- [ ] Guardar certificado, chave da API e token CSC criptografados, só no servidor.
- [ ] Especificar o módulo M10 em `docs/modulos/`.

**Nota de serviço (NFS-e):** a loja de perfumaria vende produto, então emite NFC-e. A NFS-e serve para a Kynovia cobrar a mensalidade das lojas (M18), pelo CNPJ da Kynovia, e não precisa estar dentro do produto.

### B-02 Meio de pagamento para Pix e cartão
**Decisão pendente:** qual provedor usar para Pix dinâmico e cartão. Asaas, Mercado Pago ou o que a loja já tem na maquininha.

**Tarefas:**
- [ ] Comparar taxas de Pix e cartão de cada provedor.
- [ ] Confirmar se o provedor tem Pix dinâmico por API.
- [ ] Separar o provedor de pagamento do provedor de nota, para não criar dependência entre os dois.

### B-03 Envio de e-mail com domínio próprio da loja
Entrega junto com o M12 do mapa de módulos. Depende do domínio adquirido pelos responsáveis.

## V2 (depois de março de 2027)

### B-04 Multilojas
Depende do M14 e da estrutura de `loja_id` já prevista no design do sistema.

### B-05 WhatsApp automatizado pela Aura
Virou o M19 (`docs/modulos/m19-aura-whatsapp.md`). A fase A é construída em homologação e liga na loja piloto depois do lançamento. Depende dos modelos de mensagem por produto e da produção da Aura.

## Fora do roadmap por enquanto

- Custo de dinheiro e planos de despesa. Ficam para a V3 (M17).
- Cobrança da Kynovia pelos tenants. Fica para a V3 (M18).
