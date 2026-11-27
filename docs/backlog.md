# Backlog do Kynovia Store

Itens que ficam para depois do lançamento de 12/12/2026, com a decisão pendente e a referência de quem decide. Cada item vira especificação própria em `docs/modulos/` quando entrar em uma versão.

## V1 (janeiro a fevereiro de 2027)

### B-01 Emissão fiscal de NFC-e e NF-e
**Pré-requisito:** CNPJ ativo da loja, certificado digital A1 e cadastro na SEFAZ do estado.

**Decisão pendente:** emissão própria ou por API de terceiros. Recomendação atual: API de terceiros, com uma camada de emissão própria no Kynovia Store, para trocar de fornecedor sem refazer o PDV.

**Opções avaliadas (dez/2026, a confirmar antes de contratar):**

| Opção | Como funciona | Observação |
|---|---|---|
| Focus NFe | API REST para NF-e e NFC-e, com cancelamento, reenvio, inutilização e contingência | Aceita só certificado A1. Plano para 1 CNPJ com pacote de 100 notas e R$ 0,10 por nota extra. Teste grátis de 30 dias |
| NFE.io | API REST, com integração pronta com Pagar.me e Mercado Pago via Pluga | Plano base de NFC-e a R$ 220 por mês |
| Asaas (ERP) | NFS-e automática e NF-e de produto pelo ERP do Asaas | Cobrança de R$ 0,49 por nota de serviço. NFC-e por API não confirmada |
| Mercado Pago (Sistema de Gestão) | Emissor próprio de NF-e e NFC-e, sem software externo | Emissão fica no sistema do Mercado Pago, não no Kynovia Store |

**Tarefas:**
- [ ] Comparar custo mensal pelo volume estimado de vendas da loja.
- [ ] Confirmar com o Asaas e o Mercado Pago se a NFC-e sai por API.
- [ ] Confirmar com o contador: certificado A1, ICMS e ST de perfumaria, regime tributário.
- [ ] Definir a camada de emissão: interface única, fila de envio e contingência.
- [ ] Guardar certificado e token CSC criptografados, só no servidor.
- [ ] Especificar o módulo M10 em `docs/modulos/`.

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
Integração do recibo com a Aura, que usa a Zernio. Depende do estado da integração da Aura com outros produtos.

## Fora do roadmap por enquanto

- Custo de dinheiro e planos de despesa. Ficam para a V3 (M17).
- Cobrança da Kynovia pelos tenants. Fica para a V3 (M18).
