
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "aura_eventos": {
                  Row: {
                    "id": string,"recebido_em": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"recebido_em"?: string,"tipo": string
                  }
                  Update: {
                    "id"?: string,"recebido_em"?: string,"tipo"?: string
                  }
                  Relationships: [
                    
                  ]
                },"caixa_movimentos": {
                  Row: {
                    "caixa_id": string,"id": number,"loja_id": string,"motivo": string,"quando": string,"quem": string | null,"tenant_id": string,"tipo": string,"valor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "caixa_id": string,"id"?: never,"loja_id": string,"motivo": string,"quando"?: string,"quem"?: string | null,"tenant_id": string,"tipo": string,"valor": number
                  }
                  Update: {
                    "caixa_id"?: string,"id"?: never,"loja_id"?: string,"motivo"?: string,"quando"?: string,"quem"?: string | null,"tenant_id"?: string,"tipo"?: string,"valor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "caixa_movimentos_caixa_id_fkey"
      columns: ["caixa_id"]
isOneToOne: false
      referencedRelation: "caixas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "caixa_movimentos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"caixas": {
                  Row: {
                    "aberto_em": string,"aberto_por": string | null,"diferenca": number | null,"dinheiro_contado": number | null,"dinheiro_esperado": number | null,"estado": string,"fechado_em": string | null,"fechado_por": string | null,"fundo": number,"id": string,"loja_id": string,"resumo": Json | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aberto_em"?: string,"aberto_por"?: string | null,"diferenca"?: number | null,"dinheiro_contado"?: number | null,"dinheiro_esperado"?: number | null,"estado"?: string,"fechado_em"?: string | null,"fechado_por"?: string | null,"fundo": number,"id"?: string,"loja_id": string,"resumo"?: Json | null,"tenant_id": string
                  }
                  Update: {
                    "aberto_em"?: string,"aberto_por"?: string | null,"diferenca"?: number | null,"dinheiro_contado"?: number | null,"dinheiro_esperado"?: number | null,"estado"?: string,"fechado_em"?: string | null,"fechado_por"?: string | null,"fundo"?: number,"id"?: string,"loja_id"?: string,"resumo"?: Json | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "caixas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"carrinhos": {
                  Row: {
                    "atualizado_em": string,"criado_em": string,"dono_id": string,"enviado_em": string | null,"estado": string,"expira_em": string,"id": string,"loja_id": string,"puxado_por": string | null,"referencia": string | null,"tenant_id": string,"vendedor_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"criado_em"?: string,"dono_id": string,"enviado_em"?: string | null,"estado"?: string,"expira_em": string,"id"?: string,"loja_id": string,"puxado_por"?: string | null,"referencia"?: string | null,"tenant_id": string,"vendedor_id"?: string | null
                  }
                  Update: {
                    "atualizado_em"?: string,"criado_em"?: string,"dono_id"?: string,"enviado_em"?: string | null,"estado"?: string,"expira_em"?: string,"id"?: string,"loja_id"?: string,"puxado_por"?: string | null,"referencia"?: string | null,"tenant_id"?: string,"vendedor_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "carrinhos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "carrinhos_vendedor_id_fkey"
      columns: ["vendedor_id"]
isOneToOne: false
      referencedRelation: "vendedores"
      referencedColumns: ["id"]
    }
                  ]
                },"carrinhos_itens": {
                  Row: {
                    "carrinho_id": string,"id": number,"incluido_em": string,"loja_id": string,"quantidade": number,"tenant_id": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carrinho_id": string,"id"?: never,"incluido_em"?: string,"loja_id": string,"quantidade": number,"tenant_id": string,"variacao_id": string
                  }
                  Update: {
                    "carrinho_id"?: string,"id"?: never,"incluido_em"?: string,"loja_id"?: string,"quantidade"?: number,"tenant_id"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "carrinhos_itens_carrinho_id_fkey"
      columns: ["carrinho_id"]
isOneToOne: false
      referencedRelation: "carrinhos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "carrinhos_itens_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "carrinhos_itens_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"categorias_despesa": {
                  Row: {
                    "ativa": boolean,"criada_em": string,"grupo": string,"id": string,"loja_id": string,"nome": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ativa"?: boolean,"criada_em"?: string,"grupo"?: string,"id"?: string,"loja_id": string,"nome": string,"tenant_id": string
                  }
                  Update: {
                    "ativa"?: boolean,"criada_em"?: string,"grupo"?: string,"id"?: string,"loja_id"?: string,"nome"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categorias_despesa_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"clientes": {
                  Row: {
                    "aceita_email": boolean,"aceita_whatsapp": boolean,"aceita_whatsapp_em": string | null,"busca": string,"cpf": string | null,"criado_em": string,"criado_por": string | null,"email": string | null,"email_recusado_em": string | null,"id": string,"loja_id": string,"nome": string,"telefone": string | null,"tenant_id": string,"whatsapp_recusado_em": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aceita_email"?: boolean,"aceita_whatsapp"?: boolean,"aceita_whatsapp_em"?: string | null,"busca"?: string,"cpf"?: string | null,"criado_em"?: string,"criado_por"?: string | null,"email"?: string | null,"email_recusado_em"?: string | null,"id"?: string,"loja_id": string,"nome": string,"telefone"?: string | null,"tenant_id": string,"whatsapp_recusado_em"?: string | null
                  }
                  Update: {
                    "aceita_email"?: boolean,"aceita_whatsapp"?: boolean,"aceita_whatsapp_em"?: string | null,"busca"?: string,"cpf"?: string | null,"criado_em"?: string,"criado_por"?: string | null,"email"?: string | null,"email_recusado_em"?: string | null,"id"?: string,"loja_id"?: string,"nome"?: string,"telefone"?: string | null,"tenant_id"?: string,"whatsapp_recusado_em"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clientes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"comissoes_fechamentos": {
                  Row: {
                    "fechado_em": string,"fechado_por": string | null,"id": string,"loja_id": string,"mes": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fechado_em"?: string,"fechado_por"?: string | null,"id"?: string,"loja_id": string,"mes": string,"tenant_id": string
                  }
                  Update: {
                    "fechado_em"?: string,"fechado_por"?: string | null,"id"?: string,"loja_id"?: string,"mes"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comissoes_fechamentos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"comissoes_vendedores": {
                  Row: {
                    "base": number,"bruto": number,"comissao": number,"descontos": number,"devolucoes": number,"fechamento_id": string,"forma_id": string | null,"loja_id": string,"pago_em": string | null,"pago_por": string | null,"tenant_id": string,"vendas": number,"vendedor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base": number,"bruto": number,"comissao": number,"descontos": number,"devolucoes"?: number,"fechamento_id": string,"forma_id"?: string | null,"loja_id": string,"pago_em"?: string | null,"pago_por"?: string | null,"tenant_id": string,"vendas": number,"vendedor_id": string
                  }
                  Update: {
                    "base"?: number,"bruto"?: number,"comissao"?: number,"descontos"?: number,"devolucoes"?: number,"fechamento_id"?: string,"forma_id"?: string | null,"loja_id"?: string,"pago_em"?: string | null,"pago_por"?: string | null,"tenant_id"?: string,"vendas"?: number,"vendedor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comissoes_vendedores_fechamento_id_fkey"
      columns: ["fechamento_id"]
isOneToOne: false
      referencedRelation: "comissoes_fechamentos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comissoes_vendedores_forma_id_fkey"
      columns: ["forma_id"]
isOneToOne: false
      referencedRelation: "formas_pagamento"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comissoes_vendedores_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comissoes_vendedores_vendedor_id_fkey"
      columns: ["vendedor_id"]
isOneToOne: false
      referencedRelation: "vendedores"
      referencedColumns: ["id"]
    }
                  ]
                },"contagens": {
                  Row: {
                    "aberta_em": string,"aberta_por": string | null,"arquivo": string | null,"estado": string,"fechada_em": string | null,"fechada_por": string | null,"id": string,"local_id": string,"loja_id": string,"marca_id": string | null,"origem": string,"tenant_id": string,"tipo": string,"tipo_produto": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aberta_em"?: string,"aberta_por"?: string | null,"arquivo"?: string | null,"estado"?: string,"fechada_em"?: string | null,"fechada_por"?: string | null,"id"?: string,"local_id": string,"loja_id": string,"marca_id"?: string | null,"origem"?: string,"tenant_id": string,"tipo": string,"tipo_produto"?: string | null
                  }
                  Update: {
                    "aberta_em"?: string,"aberta_por"?: string | null,"arquivo"?: string | null,"estado"?: string,"fechada_em"?: string | null,"fechada_por"?: string | null,"id"?: string,"local_id"?: string,"loja_id"?: string,"marca_id"?: string | null,"origem"?: string,"tenant_id"?: string,"tipo"?: string,"tipo_produto"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contagens_local_id_fkey"
      columns: ["local_id"]
isOneToOne: false
      referencedRelation: "locais_estoque"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contagens_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contagens_marca_id_fkey"
      columns: ["marca_id"]
isOneToOne: false
      referencedRelation: "marcas"
      referencedColumns: ["id"]
    }
                  ]
                },"contagens_itens": {
                  Row: {
                    "atualizado_em": string,"contado": number,"contagem_id": string,"custo": number | null,"loja_id": string,"saldo_sistema": number | null,"tenant_id": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"contado"?: number,"contagem_id": string,"custo"?: number | null,"loja_id": string,"saldo_sistema"?: number | null,"tenant_id": string,"variacao_id": string
                  }
                  Update: {
                    "atualizado_em"?: string,"contado"?: number,"contagem_id"?: string,"custo"?: number | null,"loja_id"?: string,"saldo_sistema"?: number | null,"tenant_id"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contagens_itens_contagem_id_fkey"
      columns: ["contagem_id"]
isOneToOne: false
      referencedRelation: "contagens"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contagens_itens_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contagens_itens_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"creditos_clientes": {
                  Row: {
                    "cliente_id": string,"id": number,"loja_id": string,"observacao": string | null,"origem": string,"quando": string,"quem": string | null,"referencia_id": string | null,"tenant_id": string,"valor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"id"?: never,"loja_id": string,"observacao"?: string | null,"origem": string,"quando"?: string,"quem"?: string | null,"referencia_id"?: string | null,"tenant_id": string,"valor": number
                  }
                  Update: {
                    "cliente_id"?: string,"id"?: never,"loja_id"?: string,"observacao"?: string | null,"origem"?: string,"quando"?: string,"quem"?: string | null,"referencia_id"?: string | null,"tenant_id"?: string,"valor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "creditos_clientes_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "clientes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "creditos_clientes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"despesas": {
                  Row: {
                    "cancelada_em": string | null,"cancelada_por": string | null,"categoria_id": string,"comprovante_path": string | null,"criada_em": string,"criada_por": string | null,"data_pagamento": string | null,"descricao": string,"estado": string,"forma_id": string | null,"id": string,"loja_id": string,"mes_referencia": string | null,"motivo_cancelamento": string | null,"observacao": string | null,"paga_por": string | null,"recorrente_id": string | null,"sangria_id": number | null,"tenant_id": string,"valor_pago": number | null,"valor_previsto": number,"vencimento": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelada_em"?: string | null,"cancelada_por"?: string | null,"categoria_id": string,"comprovante_path"?: string | null,"criada_em"?: string,"criada_por"?: string | null,"data_pagamento"?: string | null,"descricao": string,"estado": string,"forma_id"?: string | null,"id": string,"loja_id": string,"mes_referencia"?: string | null,"motivo_cancelamento"?: string | null,"observacao"?: string | null,"paga_por"?: string | null,"recorrente_id"?: string | null,"sangria_id"?: number | null,"tenant_id": string,"valor_pago"?: number | null,"valor_previsto": number,"vencimento"?: string | null
                  }
                  Update: {
                    "cancelada_em"?: string | null,"cancelada_por"?: string | null,"categoria_id"?: string,"comprovante_path"?: string | null,"criada_em"?: string,"criada_por"?: string | null,"data_pagamento"?: string | null,"descricao"?: string,"estado"?: string,"forma_id"?: string | null,"id"?: string,"loja_id"?: string,"mes_referencia"?: string | null,"motivo_cancelamento"?: string | null,"observacao"?: string | null,"paga_por"?: string | null,"recorrente_id"?: string | null,"sangria_id"?: number | null,"tenant_id"?: string,"valor_pago"?: number | null,"valor_previsto"?: number,"vencimento"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "despesas_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias_despesa"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "despesas_forma_id_fkey"
      columns: ["forma_id"]
isOneToOne: false
      referencedRelation: "formas_pagamento"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "despesas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "despesas_recorrente_id_fkey"
      columns: ["recorrente_id"]
isOneToOne: false
      referencedRelation: "despesas_recorrentes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "despesas_sangria_id_fkey"
      columns: ["sangria_id"]
isOneToOne: false
      referencedRelation: "caixa_movimentos"
      referencedColumns: ["id"]
    }
                  ]
                },"despesas_recorrentes": {
                  Row: {
                    "ativa": boolean,"categoria_id": string,"criada_em": string,"criada_por": string | null,"descricao": string,"dia_vencimento": number,"id": string,"loja_id": string,"tenant_id": string,"ultimo_mes": string | null,"valor_fixo": boolean,"valor_previsto": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ativa"?: boolean,"categoria_id": string,"criada_em"?: string,"criada_por"?: string | null,"descricao": string,"dia_vencimento": number,"id"?: string,"loja_id": string,"tenant_id": string,"ultimo_mes"?: string | null,"valor_fixo"?: boolean,"valor_previsto": number
                  }
                  Update: {
                    "ativa"?: boolean,"categoria_id"?: string,"criada_em"?: string,"criada_por"?: string | null,"descricao"?: string,"dia_vencimento"?: number,"id"?: string,"loja_id"?: string,"tenant_id"?: string,"ultimo_mes"?: string | null,"valor_fixo"?: boolean,"valor_previsto"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "despesas_recorrentes_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias_despesa"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "despesas_recorrentes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"devolucoes": {
                  Row: {
                    "caixa_id": string,"cliente_id": string | null,"forma_reembolso_id": string | null,"id": string,"liberada_por": string | null,"loja_id": string,"observacao": string | null,"registrada_em": string,"registrada_por": string | null,"tenant_id": string,"valor_credito": number,"valor_fiado": number,"valor_reembolsado": number,"valor_total": number,"venda_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "caixa_id": string,"cliente_id"?: string | null,"forma_reembolso_id"?: string | null,"id": string,"liberada_por"?: string | null,"loja_id": string,"observacao"?: string | null,"registrada_em"?: string,"registrada_por"?: string | null,"tenant_id": string,"valor_credito"?: number,"valor_fiado"?: number,"valor_reembolsado"?: number,"valor_total"?: number,"venda_id": string
                  }
                  Update: {
                    "caixa_id"?: string,"cliente_id"?: string | null,"forma_reembolso_id"?: string | null,"id"?: string,"liberada_por"?: string | null,"loja_id"?: string,"observacao"?: string | null,"registrada_em"?: string,"registrada_por"?: string | null,"tenant_id"?: string,"valor_credito"?: number,"valor_fiado"?: number,"valor_reembolsado"?: number,"valor_total"?: number,"venda_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "devolucoes_caixa_id_fkey"
      columns: ["caixa_id"]
isOneToOne: false
      referencedRelation: "caixas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devolucoes_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "clientes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devolucoes_forma_reembolso_id_fkey"
      columns: ["forma_reembolso_id"]
isOneToOne: false
      referencedRelation: "formas_pagamento"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devolucoes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devolucoes_venda_id_fkey"
      columns: ["venda_id"]
isOneToOne: false
      referencedRelation: "vendas"
      referencedColumns: ["id"]
    }
                  ]
                },"devolucoes_itens": {
                  Row: {
                    "custo_unitario": number | null,"devolucao_id": string,"estado": string,"id": number,"loja_id": string,"quantidade": number,"tenant_id": string,"valor": number,"variacao_id": string,"venda_item_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "custo_unitario"?: number | null,"devolucao_id": string,"estado": string,"id"?: never,"loja_id": string,"quantidade": number,"tenant_id": string,"valor": number,"variacao_id": string,"venda_item_id": number
                  }
                  Update: {
                    "custo_unitario"?: number | null,"devolucao_id"?: string,"estado"?: string,"id"?: never,"loja_id"?: string,"quantidade"?: number,"tenant_id"?: string,"valor"?: number,"variacao_id"?: string,"venda_item_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "devolucoes_itens_devolucao_id_fkey"
      columns: ["devolucao_id"]
isOneToOne: false
      referencedRelation: "devolucoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devolucoes_itens_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devolucoes_itens_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devolucoes_itens_venda_item_id_fkey"
      columns: ["venda_item_id"]
isOneToOne: false
      referencedRelation: "vendas_itens"
      referencedColumns: ["id"]
    }
                  ]
                },"entradas": {
                  Row: {
                    "cancelada_em": string | null,"cancelada_por": string | null,"criada_em": string,"criada_por": string | null,"data": string,"documento": string | null,"estado": string,"fornecedor": string | null,"id": string,"itens": number,"local_id": string,"loja_id": string,"motivo_cancelamento": string | null,"observacao": string | null,"tenant_id": string,"total": number,"unidades": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelada_em"?: string | null,"cancelada_por"?: string | null,"criada_em"?: string,"criada_por"?: string | null,"data": string,"documento"?: string | null,"estado"?: string,"fornecedor"?: string | null,"id": string,"itens"?: number,"local_id": string,"loja_id": string,"motivo_cancelamento"?: string | null,"observacao"?: string | null,"tenant_id": string,"total"?: number,"unidades"?: number
                  }
                  Update: {
                    "cancelada_em"?: string | null,"cancelada_por"?: string | null,"criada_em"?: string,"criada_por"?: string | null,"data"?: string,"documento"?: string | null,"estado"?: string,"fornecedor"?: string | null,"id"?: string,"itens"?: number,"local_id"?: string,"loja_id"?: string,"motivo_cancelamento"?: string | null,"observacao"?: string | null,"tenant_id"?: string,"total"?: number,"unidades"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "entradas_local_id_fkey"
      columns: ["local_id"]
isOneToOne: false
      referencedRelation: "locais_estoque"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entradas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"entradas_itens": {
                  Row: {
                    "custo_unitario": number,"entrada_id": string,"id": number,"loja_id": string,"quantidade": number,"tenant_id": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "custo_unitario": number,"entrada_id": string,"id"?: never,"loja_id": string,"quantidade": number,"tenant_id": string,"variacao_id": string
                  }
                  Update: {
                    "custo_unitario"?: number,"entrada_id"?: string,"id"?: never,"loja_id"?: string,"quantidade"?: number,"tenant_id"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "entradas_itens_entrada_id_fkey"
      columns: ["entrada_id"]
isOneToOne: false
      referencedRelation: "entradas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entradas_itens_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "entradas_itens_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"envios_email": {
                  Row: {
                    "atualizado_em": string,"automatico": boolean,"cliente_id": string | null,"criado_em": string,"destinatario": string,"devolucao_id": string | null,"erro": string | null,"estado": string,"id": string,"loja_id": string,"pedido_por": string | null,"resend_id": string | null,"tenant_id": string,"tipo": string,"venda_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"automatico"?: boolean,"cliente_id"?: string | null,"criado_em"?: string,"destinatario": string,"devolucao_id"?: string | null,"erro"?: string | null,"estado"?: string,"id"?: string,"loja_id": string,"pedido_por"?: string | null,"resend_id"?: string | null,"tenant_id": string,"tipo": string,"venda_id"?: string | null
                  }
                  Update: {
                    "atualizado_em"?: string,"automatico"?: boolean,"cliente_id"?: string | null,"criado_em"?: string,"destinatario"?: string,"devolucao_id"?: string | null,"erro"?: string | null,"estado"?: string,"id"?: string,"loja_id"?: string,"pedido_por"?: string | null,"resend_id"?: string | null,"tenant_id"?: string,"tipo"?: string,"venda_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "envios_email_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "clientes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "envios_email_devolucao_id_fkey"
      columns: ["devolucao_id"]
isOneToOne: false
      referencedRelation: "devolucoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "envios_email_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "envios_email_venda_id_fkey"
      columns: ["venda_id"]
isOneToOne: false
      referencedRelation: "vendas"
      referencedColumns: ["id"]
    }
                  ]
                },"envios_whatsapp": {
                  Row: {
                    "atualizado_em": string | null,"aura_mensagem_id": string | null,"cliente_id": string | null,"devolucao_id": string | null,"erro": string | null,"id": number,"loja_id": string,"origem": string,"quando": string,"quem": string | null,"situacao": string | null,"tenant_id": string,"tipo": string,"venda_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string | null,"aura_mensagem_id"?: string | null,"cliente_id"?: string | null,"devolucao_id"?: string | null,"erro"?: string | null,"id"?: never,"loja_id": string,"origem"?: string,"quando"?: string,"quem"?: string | null,"situacao"?: string | null,"tenant_id": string,"tipo": string,"venda_id": string
                  }
                  Update: {
                    "atualizado_em"?: string | null,"aura_mensagem_id"?: string | null,"cliente_id"?: string | null,"devolucao_id"?: string | null,"erro"?: string | null,"id"?: never,"loja_id"?: string,"origem"?: string,"quando"?: string,"quem"?: string | null,"situacao"?: string | null,"tenant_id"?: string,"tipo"?: string,"venda_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "envios_whatsapp_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "clientes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "envios_whatsapp_devolucao_id_fkey"
      columns: ["devolucao_id"]
isOneToOne: false
      referencedRelation: "devolucoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "envios_whatsapp_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "envios_whatsapp_venda_id_fkey"
      columns: ["venda_id"]
isOneToOne: false
      referencedRelation: "vendas"
      referencedColumns: ["id"]
    }
                  ]
                },"fiados": {
                  Row: {
                    "cliente_id": string,"criado_em": string,"estado": string,"id": string,"loja_id": string,"motivo_perdao": string | null,"perdoado_em": string | null,"perdoado_por": string | null,"recebido": number,"tenant_id": string,"valor": number,"valor_perdoado": number | null,"vencimento": string,"venda_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"criado_em"?: string,"estado"?: string,"id"?: string,"loja_id": string,"motivo_perdao"?: string | null,"perdoado_em"?: string | null,"perdoado_por"?: string | null,"recebido"?: number,"tenant_id": string,"valor": number,"valor_perdoado"?: number | null,"vencimento": string,"venda_id": string
                  }
                  Update: {
                    "cliente_id"?: string,"criado_em"?: string,"estado"?: string,"id"?: string,"loja_id"?: string,"motivo_perdao"?: string | null,"perdoado_em"?: string | null,"perdoado_por"?: string | null,"recebido"?: number,"tenant_id"?: string,"valor"?: number,"valor_perdoado"?: number | null,"vencimento"?: string,"venda_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fiados_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "clientes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fiados_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fiados_venda_id_fkey"
      columns: ["venda_id"]
isOneToOne: false
      referencedRelation: "vendas"
      referencedColumns: ["id"]
    }
                  ]
                },"fiados_cobrancas": {
                  Row: {
                    "cliente_id": string,"fiados": (string)[],"id": number,"loja_id": string,"quando": string,"quem": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"fiados": (string)[],"id"?: never,"loja_id": string,"quando"?: string,"quem"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "cliente_id"?: string,"fiados"?: (string)[],"id"?: never,"loja_id"?: string,"quando"?: string,"quem"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fiados_cobrancas_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "clientes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fiados_cobrancas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"fiados_recebimentos": {
                  Row: {
                    "caixa_id": string,"fiado_id": string,"forma_id": string,"id": number,"loja_id": string,"quando": string,"quem": string | null,"taxa": number,"tenant_id": string,"tipo": string,"valor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "caixa_id": string,"fiado_id": string,"forma_id": string,"id"?: never,"loja_id": string,"quando"?: string,"quem"?: string | null,"taxa"?: number,"tenant_id": string,"tipo": string,"valor": number
                  }
                  Update: {
                    "caixa_id"?: string,"fiado_id"?: string,"forma_id"?: string,"id"?: never,"loja_id"?: string,"quando"?: string,"quem"?: string | null,"taxa"?: number,"tenant_id"?: string,"tipo"?: string,"valor"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "fiados_recebimentos_caixa_id_fkey"
      columns: ["caixa_id"]
isOneToOne: false
      referencedRelation: "caixas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fiados_recebimentos_fiado_id_fkey"
      columns: ["fiado_id"]
isOneToOne: false
      referencedRelation: "fiados"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fiados_recebimentos_forma_id_fkey"
      columns: ["forma_id"]
isOneToOne: false
      referencedRelation: "formas_pagamento"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fiados_recebimentos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"fiados_vencimentos": {
                  Row: {
                    "fiado_id": string,"id": number,"loja_id": string,"motivo": string,"quando": string,"quem": string | null,"tenant_id": string,"vencimento_antigo": string,"vencimento_novo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fiado_id": string,"id"?: never,"loja_id": string,"motivo": string,"quando"?: string,"quem"?: string | null,"tenant_id": string,"vencimento_antigo": string,"vencimento_novo": string
                  }
                  Update: {
                    "fiado_id"?: string,"id"?: never,"loja_id"?: string,"motivo"?: string,"quando"?: string,"quem"?: string | null,"tenant_id"?: string,"vencimento_antigo"?: string,"vencimento_novo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fiados_vencimentos_fiado_id_fkey"
      columns: ["fiado_id"]
isOneToOne: false
      referencedRelation: "fiados"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fiados_vencimentos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"formas_pagamento": {
                  Row: {
                    "ativa": boolean,"criada_em": string,"id": string,"loja_id": string,"nome": string,"taxa": number,"tenant_id": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ativa"?: boolean,"criada_em"?: string,"id"?: string,"loja_id": string,"nome": string,"taxa"?: number,"tenant_id": string,"tipo": string
                  }
                  Update: {
                    "ativa"?: boolean,"criada_em"?: string,"id"?: string,"loja_id"?: string,"nome"?: string,"taxa"?: number,"tenant_id"?: string,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "formas_pagamento_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"gestor_avisos": {
                  Row: {
                    "criado_em": string,"id": number,"loja_id": string,"ref": string | null,"tenant_id": string,"texto": string,"tipo": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "criado_em"?: string,"id"?: never,"loja_id": string,"ref"?: string | null,"tenant_id": string,"texto": string,"tipo": string,"usuario_id": string
                  }
                  Update: {
                    "criado_em"?: string,"id"?: never,"loja_id"?: string,"ref"?: string | null,"tenant_id"?: string,"texto"?: string,"tipo"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gestor_avisos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"gestor_inscricoes": {
                  Row: {
                    "aparelho": string | null,"auth": string,"criada_em": string,"endpoint": string,"id": number,"loja_id": string,"p256dh": string,"tenant_id": string,"ultimo_envio_em": string | null,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aparelho"?: string | null,"auth": string,"criada_em"?: string,"endpoint": string,"id"?: never,"loja_id": string,"p256dh": string,"tenant_id": string,"ultimo_envio_em"?: string | null,"usuario_id": string
                  }
                  Update: {
                    "aparelho"?: string | null,"auth"?: string,"criada_em"?: string,"endpoint"?: string,"id"?: never,"loja_id"?: string,"p256dh"?: string,"tenant_id"?: string,"ultimo_envio_em"?: string | null,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gestor_inscricoes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"gestor_preferencias": {
                  Row: {
                    "atualizado_em": string,"cancelamento": boolean,"desconto": boolean,"esconder_valores": boolean,"fechamento": boolean,"loja_id": string,"resumo_dia": boolean,"tenant_id": string,"usuario_id": string,"venda": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"cancelamento"?: boolean,"desconto"?: boolean,"esconder_valores"?: boolean,"fechamento"?: boolean,"loja_id": string,"resumo_dia"?: boolean,"tenant_id": string,"usuario_id": string,"venda"?: boolean
                  }
                  Update: {
                    "atualizado_em"?: string,"cancelamento"?: boolean,"desconto"?: boolean,"esconder_valores"?: boolean,"fechamento"?: boolean,"loja_id"?: string,"resumo_dia"?: boolean,"tenant_id"?: string,"usuario_id"?: string,"venda"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "gestor_preferencias_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"historico_precos": {
                  Row: {
                    "campo": string,"id": number,"loja_id": string,"quando": string,"quem": string | null,"tenant_id": string,"valor_anterior": number | null,"valor_novo": number | null,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campo": string,"id"?: never,"loja_id": string,"quando"?: string,"quem"?: string | null,"tenant_id": string,"valor_anterior"?: number | null,"valor_novo"?: number | null,"variacao_id": string
                  }
                  Update: {
                    "campo"?: string,"id"?: never,"loja_id"?: string,"quando"?: string,"quem"?: string | null,"tenant_id"?: string,"valor_anterior"?: number | null,"valor_novo"?: number | null,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "historico_precos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "historico_precos_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"importacoes_catalogo": {
                  Row: {
                    "arquivo": string | null,"criada_em": string,"id": string,"linhas_com_erro": number,"loja_id": string,"produtos_criados": number,"quem": string | null,"tenant_id": string,"variacoes_atualizadas": number,"variacoes_criadas": number
                  }
                  ComputedFields: never
                  Insert: {
                    "arquivo"?: string | null,"criada_em"?: string,"id"?: string,"linhas_com_erro"?: number,"loja_id"?: string,"produtos_criados"?: number,"quem"?: string | null,"tenant_id"?: string,"variacoes_atualizadas"?: number,"variacoes_criadas"?: number
                  }
                  Update: {
                    "arquivo"?: string | null,"criada_em"?: string,"id"?: string,"linhas_com_erro"?: number,"loja_id"?: string,"produtos_criados"?: number,"quem"?: string | null,"tenant_id"?: string,"variacoes_atualizadas"?: number,"variacoes_criadas"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "importacoes_catalogo_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"kits_componentes": {
                  Row: {
                    "kit_variacao_id": string,"loja_id": string,"quantidade": number,"tenant_id": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "kit_variacao_id": string,"loja_id": string,"quantidade": number,"tenant_id": string,"variacao_id": string
                  }
                  Update: {
                    "kit_variacao_id"?: string,"loja_id"?: string,"quantidade"?: number,"tenant_id"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kits_componentes_kit_variacao_id_fkey"
      columns: ["kit_variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kits_componentes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kits_componentes_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"locais_estoque": {
                  Row: {
                    "ativo": boolean,"criado_em": string,"id": string,"loja_id": string,"nome": string,"padrao": boolean,"tenant_id": string,"vende": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "ativo"?: boolean,"criado_em"?: string,"id"?: string,"loja_id": string,"nome": string,"padrao"?: boolean,"tenant_id": string,"vende"?: boolean
                  }
                  Update: {
                    "ativo"?: boolean,"criado_em"?: string,"id"?: string,"loja_id"?: string,"nome"?: string,"padrao"?: boolean,"tenant_id"?: string,"vende"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "locais_estoque_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"lojas": {
                  Row: {
                    "ativada_em": string | null,"atualizada_em": string,"bairro": string | null,"cep": string | null,"cidade": string | null,"comissao_padrao": number,"complemento": string | null,"cor_destaque": string | null,"cor_marca": string | null,"criada_em": string,"documento": string | null,"email_resposta": string | null,"emissao_fiscal_ativa": boolean,"estado": string,"etapa_concluida": number,"id": string,"limite_desconto": number,"logo_path": string | null,"logradouro": string | null,"nome": string,"numero": string | null,"prazo_troca": number,"remetente_nome": string | null,"telefone": string | null,"tenant_id": string,"tipo_documento": string | null,"uf": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ativada_em"?: string | null,"atualizada_em"?: string,"bairro"?: string | null,"cep"?: string | null,"cidade"?: string | null,"comissao_padrao"?: number,"complemento"?: string | null,"cor_destaque"?: string | null,"cor_marca"?: string | null,"criada_em"?: string,"documento"?: string | null,"email_resposta"?: string | null,"emissao_fiscal_ativa"?: boolean,"estado"?: string,"etapa_concluida"?: number,"id"?: string,"limite_desconto"?: number,"logo_path"?: string | null,"logradouro"?: string | null,"nome": string,"numero"?: string | null,"prazo_troca"?: number,"remetente_nome"?: string | null,"telefone"?: string | null,"tenant_id": string,"tipo_documento"?: string | null,"uf"?: string | null
                  }
                  Update: {
                    "ativada_em"?: string | null,"atualizada_em"?: string,"bairro"?: string | null,"cep"?: string | null,"cidade"?: string | null,"comissao_padrao"?: number,"complemento"?: string | null,"cor_destaque"?: string | null,"cor_marca"?: string | null,"criada_em"?: string,"documento"?: string | null,"email_resposta"?: string | null,"emissao_fiscal_ativa"?: boolean,"estado"?: string,"etapa_concluida"?: number,"id"?: string,"limite_desconto"?: number,"logo_path"?: string | null,"logradouro"?: string | null,"nome"?: string,"numero"?: string | null,"prazo_troca"?: number,"remetente_nome"?: string | null,"telefone"?: string | null,"tenant_id"?: string,"tipo_documento"?: string | null,"uf"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"marcas": {
                  Row: {
                    "ativo": boolean,"criada_em": string,"id": string,"loja_id": string,"nome": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ativo"?: boolean,"criada_em"?: string,"id"?: string,"loja_id"?: string,"nome": string,"tenant_id"?: string
                  }
                  Update: {
                    "ativo"?: boolean,"criada_em"?: string,"id"?: string,"loja_id"?: string,"nome"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "marcas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"movimentos": {
                  Row: {
                    "custo_unitario": number | null,"id": number,"local_id": string,"loja_id": string,"observacao": string | null,"origem_id": string | null,"origem_tipo": string | null,"quando": string,"quantidade": number,"quem": string | null,"saldo_apos": number,"tenant_id": string,"tipo": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "custo_unitario"?: number | null,"id"?: never,"local_id": string,"loja_id": string,"observacao"?: string | null,"origem_id"?: string | null,"origem_tipo"?: string | null,"quando"?: string,"quantidade": number,"quem"?: string | null,"saldo_apos": number,"tenant_id": string,"tipo": string,"variacao_id": string
                  }
                  Update: {
                    "custo_unitario"?: number | null,"id"?: never,"local_id"?: string,"loja_id"?: string,"observacao"?: string | null,"origem_id"?: string | null,"origem_tipo"?: string | null,"quando"?: string,"quantidade"?: number,"quem"?: string | null,"saldo_apos"?: number,"tenant_id"?: string,"tipo"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimentos_local_id_fkey"
      columns: ["local_id"]
isOneToOne: false
      referencedRelation: "locais_estoque"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimentos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimentos_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"perdas": {
                  Row: {
                    "decidida_em": string | null,"decidida_por": string | null,"estado": string,"foto_path": string | null,"id": string,"local_id": string,"loja_id": string,"motivo": string,"motivo_recusa": string | null,"observacao": string | null,"quantidade": number,"registrada_em": string,"registrada_por": string | null,"tenant_id": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "decidida_em"?: string | null,"decidida_por"?: string | null,"estado"?: string,"foto_path"?: string | null,"id": string,"local_id": string,"loja_id": string,"motivo": string,"motivo_recusa"?: string | null,"observacao"?: string | null,"quantidade": number,"registrada_em"?: string,"registrada_por"?: string | null,"tenant_id": string,"variacao_id": string
                  }
                  Update: {
                    "decidida_em"?: string | null,"decidida_por"?: string | null,"estado"?: string,"foto_path"?: string | null,"id"?: string,"local_id"?: string,"loja_id"?: string,"motivo"?: string,"motivo_recusa"?: string | null,"observacao"?: string | null,"quantidade"?: number,"registrada_em"?: string,"registrada_por"?: string | null,"tenant_id"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "perdas_local_id_fkey"
      columns: ["local_id"]
isOneToOne: false
      referencedRelation: "locais_estoque"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "perdas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "perdas_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"perdas_valores": {
                  Row: {
                    "competencia": string,"custo_unitario": number,"loja_id": string,"perda_id": string,"tenant_id": string,"valor_total": number
                  }
                  ComputedFields: never
                  Insert: {
                    "competencia": string,"custo_unitario": number,"loja_id": string,"perda_id": string,"tenant_id": string,"valor_total": number
                  }
                  Update: {
                    "competencia"?: string,"custo_unitario"?: number,"loja_id"?: string,"perda_id"?: string,"tenant_id"?: string,"valor_total"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "perdas_valores_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "perdas_valores_perda_id_fkey"
      columns: ["perda_id"]
isOneToOne: true
      referencedRelation: "perdas"
      referencedColumns: ["id"]
    }
                  ]
                },"produtos": {
                  Row: {
                    "ativo": boolean,"atualizado_em": string,"busca": string,"concentracao": string | null,"criado_em": string,"descricao": string | null,"foto_path": string | null,"genero": string | null,"id": string,"loja_id": string,"marca_id": string | null,"nome": string,"tenant_id": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ativo"?: boolean,"atualizado_em"?: string,"busca"?: string,"concentracao"?: string | null,"criado_em"?: string,"descricao"?: string | null,"foto_path"?: string | null,"genero"?: string | null,"id"?: string,"loja_id"?: string,"marca_id"?: string | null,"nome": string,"tenant_id"?: string,"tipo": string
                  }
                  Update: {
                    "ativo"?: boolean,"atualizado_em"?: string,"busca"?: string,"concentracao"?: string | null,"criado_em"?: string,"descricao"?: string | null,"foto_path"?: string | null,"genero"?: string | null,"id"?: string,"loja_id"?: string,"marca_id"?: string | null,"nome"?: string,"tenant_id"?: string,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "produtos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "produtos_marca_id_fkey"
      columns: ["marca_id"]
isOneToOne: false
      referencedRelation: "marcas"
      referencedColumns: ["id"]
    }
                  ]
                },"recibos_links": {
                  Row: {
                    "codigo": string,"criado_em": string,"criado_por": string | null,"devolucao_id": string | null,"expira_em": string,"id": string,"loja_id": string,"tenant_id": string,"tipo": string,"venda_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo": string,"criado_em"?: string,"criado_por"?: string | null,"devolucao_id"?: string | null,"expira_em"?: string,"id"?: string,"loja_id": string,"tenant_id": string,"tipo": string,"venda_id": string
                  }
                  Update: {
                    "codigo"?: string,"criado_em"?: string,"criado_por"?: string | null,"devolucao_id"?: string | null,"expira_em"?: string,"id"?: string,"loja_id"?: string,"tenant_id"?: string,"tipo"?: string,"venda_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recibos_links_devolucao_id_fkey"
      columns: ["devolucao_id"]
isOneToOne: false
      referencedRelation: "devolucoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recibos_links_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recibos_links_venda_id_fkey"
      columns: ["venda_id"]
isOneToOne: false
      referencedRelation: "vendas"
      referencedColumns: ["id"]
    }
                  ]
                },"saldos": {
                  Row: {
                    "atualizado_em": string,"local_id": string,"loja_id": string,"quantidade": number,"tenant_id": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"local_id": string,"loja_id": string,"quantidade"?: number,"tenant_id": string,"variacao_id": string
                  }
                  Update: {
                    "atualizado_em"?: string,"local_id"?: string,"loja_id"?: string,"quantidade"?: number,"tenant_id"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saldos_local_id_fkey"
      columns: ["local_id"]
isOneToOne: false
      referencedRelation: "locais_estoque"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saldos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saldos_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"usuarios_loja": {
                  Row: {
                    "atualizado_em": string,"criado_em": string,"email": string,"estado": string,"id": string,"loja_id": string,"nome": string | null,"papel": string,"removido_em": string | null,"tenant_id": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"criado_em"?: string,"email": string,"estado"?: string,"id"?: string,"loja_id": string,"nome"?: string | null,"papel": string,"removido_em"?: string | null,"tenant_id": string,"usuario_id": string
                  }
                  Update: {
                    "atualizado_em"?: string,"criado_em"?: string,"email"?: string,"estado"?: string,"id"?: string,"loja_id"?: string,"nome"?: string | null,"papel"?: string,"removido_em"?: string | null,"tenant_id"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "usuarios_loja_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"variacoes": {
                  Row: {
                    "ativo": boolean,"atualizada_em": string,"codigo": string,"criada_em": string,"ean": string | null,"id": string,"loja_id": string,"nome": string,"preco_venda": number | null,"produto_id": string,"tenant_id": string,"unidade": string,"volume": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ativo"?: boolean,"atualizada_em"?: string,"codigo": string,"criada_em"?: string,"ean"?: string | null,"id"?: string,"loja_id"?: string,"nome": string,"preco_venda"?: number | null,"produto_id": string,"tenant_id"?: string,"unidade"?: string,"volume"?: number | null
                  }
                  Update: {
                    "ativo"?: boolean,"atualizada_em"?: string,"codigo"?: string,"criada_em"?: string,"ean"?: string | null,"id"?: string,"loja_id"?: string,"nome"?: string,"preco_venda"?: number | null,"produto_id"?: string,"tenant_id"?: string,"unidade"?: string,"volume"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "variacoes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variacoes_produto_id_fkey"
      columns: ["produto_id"]
isOneToOne: false
      referencedRelation: "produtos"
      referencedColumns: ["id"]
    }
                  ]
                },"variacoes_custo": {
                  Row: {
                    "atualizado_em": string,"custo": number,"loja_id": string,"tenant_id": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"custo": number,"loja_id"?: string,"tenant_id"?: string,"variacao_id": string
                  }
                  Update: {
                    "atualizado_em"?: string,"custo"?: number,"loja_id"?: string,"tenant_id"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "variacoes_custo_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variacoes_custo_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: true
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"variacoes_estoque": {
                  Row: {
                    "atualizado_em": string,"loja_id": string,"minimo": number,"tenant_id": string,"variacao_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"loja_id": string,"minimo": number,"tenant_id": string,"variacao_id": string
                  }
                  Update: {
                    "atualizado_em"?: string,"loja_id"?: string,"minimo"?: number,"tenant_id"?: string,"variacao_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "variacoes_estoque_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variacoes_estoque_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: true
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    }
                  ]
                },"vendas": {
                  Row: {
                    "aceita_email": boolean,"caixa_id": string,"cancelada_caixa_id": string | null,"cancelada_em": string | null,"cancelada_por": string | null,"cliente_id": string | null,"comissao_percentual": number,"cpf_nota": string | null,"criada_em": string,"desconto_itens": number,"desconto_liberado_por": string | null,"desconto_venda": number,"estado": string,"id": string,"local_id": string,"loja_id": string,"motivo_cancelamento": string | null,"numero": number,"registrada_por": string | null,"subtotal": number,"tenant_id": string,"total": number,"troco": number,"vendedor_id": string | null,"vendedor_usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "aceita_email"?: boolean,"caixa_id": string,"cancelada_caixa_id"?: string | null,"cancelada_em"?: string | null,"cancelada_por"?: string | null,"cliente_id"?: string | null,"comissao_percentual"?: number,"cpf_nota"?: string | null,"criada_em"?: string,"desconto_itens"?: number,"desconto_liberado_por"?: string | null,"desconto_venda"?: number,"estado"?: string,"id": string,"local_id": string,"loja_id": string,"motivo_cancelamento"?: string | null,"numero": number,"registrada_por"?: string | null,"subtotal": number,"tenant_id": string,"total": number,"troco"?: number,"vendedor_id"?: string | null,"vendedor_usuario_id"?: string | null
                  }
                  Update: {
                    "aceita_email"?: boolean,"caixa_id"?: string,"cancelada_caixa_id"?: string | null,"cancelada_em"?: string | null,"cancelada_por"?: string | null,"cliente_id"?: string | null,"comissao_percentual"?: number,"cpf_nota"?: string | null,"criada_em"?: string,"desconto_itens"?: number,"desconto_liberado_por"?: string | null,"desconto_venda"?: number,"estado"?: string,"id"?: string,"local_id"?: string,"loja_id"?: string,"motivo_cancelamento"?: string | null,"numero"?: number,"registrada_por"?: string | null,"subtotal"?: number,"tenant_id"?: string,"total"?: number,"troco"?: number,"vendedor_id"?: string | null,"vendedor_usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendas_caixa_id_fkey"
      columns: ["caixa_id"]
isOneToOne: false
      referencedRelation: "caixas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_cancelada_caixa_id_fkey"
      columns: ["cancelada_caixa_id"]
isOneToOne: false
      referencedRelation: "caixas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "clientes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_local_id_fkey"
      columns: ["local_id"]
isOneToOne: false
      referencedRelation: "locais_estoque"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_vendedor_id_fkey1"
      columns: ["vendedor_id"]
isOneToOne: false
      referencedRelation: "vendedores"
      referencedColumns: ["id"]
    }
                  ]
                },"vendas_itens": {
                  Row: {
                    "codigo": string | null,"desconto": number,"descricao": string,"id": number,"kit": boolean,"loja_id": string,"preco_unitario": number,"presente": boolean,"quantidade": number,"tenant_id": string,"total": number,"variacao_id": string,"venda_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo"?: string | null,"desconto"?: number,"descricao": string,"id"?: never,"kit"?: boolean,"loja_id": string,"preco_unitario": number,"presente"?: boolean,"quantidade": number,"tenant_id": string,"total": number,"variacao_id": string,"venda_id": string
                  }
                  Update: {
                    "codigo"?: string | null,"desconto"?: number,"descricao"?: string,"id"?: never,"kit"?: boolean,"loja_id"?: string,"preco_unitario"?: number,"presente"?: boolean,"quantidade"?: number,"tenant_id"?: string,"total"?: number,"variacao_id"?: string,"venda_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendas_itens_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_itens_variacao_id_fkey"
      columns: ["variacao_id"]
isOneToOne: false
      referencedRelation: "variacoes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_itens_venda_id_fkey"
      columns: ["venda_id"]
isOneToOne: false
      referencedRelation: "vendas"
      referencedColumns: ["id"]
    }
                  ]
                },"vendas_itens_custo": {
                  Row: {
                    "custo_unitario": number | null,"item_id": number,"loja_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "custo_unitario"?: number | null,"item_id": number,"loja_id": string,"tenant_id": string
                  }
                  Update: {
                    "custo_unitario"?: number | null,"item_id"?: number,"loja_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendas_itens_custo_item_id_fkey"
      columns: ["item_id"]
isOneToOne: true
      referencedRelation: "vendas_itens"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_itens_custo_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"vendas_pagamentos": {
                  Row: {
                    "forma_id": string,"id": number,"loja_id": string,"parcelas": number,"taxa": number,"tenant_id": string,"tipo": string,"valor": number,"venda_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "forma_id": string,"id"?: never,"loja_id": string,"parcelas"?: number,"taxa"?: number,"tenant_id": string,"tipo": string,"valor": number,"venda_id": string
                  }
                  Update: {
                    "forma_id"?: string,"id"?: never,"loja_id"?: string,"parcelas"?: number,"taxa"?: number,"tenant_id"?: string,"tipo"?: string,"valor"?: number,"venda_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendas_pagamentos_forma_id_fkey"
      columns: ["forma_id"]
isOneToOne: false
      referencedRelation: "formas_pagamento"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_pagamentos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_pagamentos_venda_id_fkey"
      columns: ["venda_id"]
isOneToOne: false
      referencedRelation: "vendas"
      referencedColumns: ["id"]
    }
                  ]
                },"vendas_vendedor_historico": {
                  Row: {
                    "id": number,"loja_id": string,"motivo": string,"quando": string,"quem": string | null,"tenant_id": string,"venda_id": string,"vendedor_anterior": string | null,"vendedor_novo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"loja_id": string,"motivo": string,"quando"?: string,"quem"?: string | null,"tenant_id": string,"venda_id": string,"vendedor_anterior"?: string | null,"vendedor_novo": string
                  }
                  Update: {
                    "id"?: never,"loja_id"?: string,"motivo"?: string,"quando"?: string,"quem"?: string | null,"tenant_id"?: string,"venda_id"?: string,"vendedor_anterior"?: string | null,"vendedor_novo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendas_vendedor_historico_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_vendedor_historico_venda_id_fkey"
      columns: ["venda_id"]
isOneToOne: false
      referencedRelation: "vendas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_vendedor_historico_vendedor_anterior_fkey"
      columns: ["vendedor_anterior"]
isOneToOne: false
      referencedRelation: "vendedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendas_vendedor_historico_vendedor_novo_fkey"
      columns: ["vendedor_novo"]
isOneToOne: false
      referencedRelation: "vendedores"
      referencedColumns: ["id"]
    }
                  ]
                },"vendas_vistas": {
                  Row: {
                    "loja_id": string,"tenant_id": string,"usuario_id": string,"visto_em": string
                  }
                  ComputedFields: never
                  Insert: {
                    "loja_id": string,"tenant_id": string,"usuario_id": string,"visto_em"?: string
                  }
                  Update: {
                    "loja_id"?: string,"tenant_id"?: string,"usuario_id"?: string,"visto_em"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendas_vistas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"vendedores": {
                  Row: {
                    "ativo": boolean,"criado_em": string,"id": string,"loja_id": string,"nome": string,"percentual": number | null,"tenant_id": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ativo"?: boolean,"criado_em"?: string,"id"?: string,"loja_id": string,"nome": string,"percentual"?: number | null,"tenant_id": string,"usuario_id"?: string | null
                  }
                  Update: {
                    "ativo"?: boolean,"criado_em"?: string,"id"?: string,"loja_id"?: string,"nome"?: string,"percentual"?: number | null,"tenant_id"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendedores_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_lojas": {
                  Row: {
                    "atualizado_em": string,"conectado_em": string | null,"conectado_por": string | null,"loja_id": string,"numero": string | null,"recibo_automatico": boolean,"situacao": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"conectado_em"?: string | null,"conectado_por"?: string | null,"loja_id": string,"numero"?: string | null,"recibo_automatico"?: boolean,"situacao"?: string,"tenant_id": string
                  }
                  Update: {
                    "atualizado_em"?: string,"conectado_em"?: string | null,"conectado_por"?: string | null,"loja_id"?: string,"numero"?: string | null,"recibo_automatico"?: boolean,"situacao"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_lojas_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: true
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "convites_loja": {
                  Row: {
                    "aceito_em": string | null,"cancelado_em": string | null,"criado_em": string | null,"email": string | null,"estado": string | null,"expira_em": string | null,"id": string | null,"novo_pedido_em": string | null,"papel": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "aceito_em"?: string | null,"cancelado_em"?: string | null,"criado_em"?: string | null,"email"?: string | null,"estado"?: never,"expira_em"?: string | null,"id"?: string | null,"novo_pedido_em"?: string | null,"papel"?: string | null
                         }
                        Update: {
                           "aceito_em"?: string | null,"cancelado_em"?: string | null,"criado_em"?: string | null,"email"?: string | null,"estado"?: never,"expira_em"?: string | null,"id"?: string | null,"novo_pedido_em"?: string | null,"papel"?: string | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "abrir_caixa":
{ Args: { "p_fundo": number }; Returns: string
                           },
"abrir_contagem":
{ Args: { "p_local": string,"p_marca"?: string,"p_tipo": string,"p_tipo_produto"?: string }; Returns: string
                           },
"aceitar_convite":
{ Args: { "p_token": string }; Returns: Json
                           },
"aceitar_convite_por_id":
{ Args: { "p_convite_id": string }; Returns: Json
                           },
"admin_criar_tenant":
{ Args: { "p_email_dono": string,"p_nome": string }; Returns: Json
                           },
"admin_listar_tenants":
{ Args: Record<PropertyKey, never>; Returns: {
              "convite_dono": string,"convite_expira_em": string,"criado_em": string,"email_dono": string,"estado_loja": string,"etapa_concluida": number,"nome": string,"tenant_id": string
            }[]
                           },
"admin_reenviar_convite_dono":
{ Args: { "p_tenant": string }; Returns: Json
                           },
"admin_registrar_acesso":
{ Args: { "p_motivo": string,"p_tenant": string }; Returns: undefined
                           },
"ajustar_credito":
{ Args: { "p_cliente": string,"p_motivo": string,"p_valor": number }; Returns: number
                           },
"ajustar_estoque":
{ Args: { "p_local": string,"p_motivo": string,"p_quantidade": number,"p_variacao": string }; Returns: number
                           },
"apagar_inscricao_gestor":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"ativar_forma_pagamento":
{ Args: { "p_ativa": boolean,"p_forma": string }; Returns: undefined
                           },
"ativar_loja":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"buscar_catalogo":
{ Args: { "p_inicio"?: number,"p_limite"?: number,"p_marca"?: string,"p_situacao"?: string,"p_termo"?: string,"p_tipo"?: string }; Returns: {
              "ativo": boolean,"concentracao": string,"foto_path": string,"genero": string,"id": string,"marca": string,"nome": string,"preco_max": number,"preco_min": number,"tipo": string,"total": number,"variacoes": Json
            }[]
                           },
"buscar_clientes":
{ Args: { "p_limite"?: number,"p_termo": string }; Returns: {
              "aceita_email": boolean,"aceita_whatsapp": boolean,"cpf": string,"credito": number,"email": string,"fiado_aberto": number,"fiado_vencido": boolean,"id": string,"nome": string,"telefone": string
            }[]
                           },
"buscar_estoque":
{ Args: { "p_genero"?: string,"p_inicio"?: number,"p_limite"?: number,"p_marca"?: string,"p_situacao"?: string,"p_termo"?: string,"p_tipo"?: string }; Returns: {
              "ativo": boolean,"codigo": string,"custo": number,"ean": string,"marca": string,"minimo": number,"produto": string,"produto_id": string,"quantidade": number,"saldos": Json,"total": number,"variacao": string,"variacao_id": string
            }[]
                           },
"buscar_itens_venda":
{ Args: { "p_limite"?: number,"p_termo": string }; Returns: {
              "codigo": string,"ean": string,"exato": boolean,"id": string,"kit": boolean,"marca": string,"preco": number,"produto": string,"saldo": number,"saldo_outros": number,"variacao": string
            }[]
                           },
"buscar_variacoes":
{ Args: { "p_limite"?: number,"p_termo": string }; Returns: {
              "codigo": string,"custo": number,"ean": string,"exato": boolean,"id": string,"marca": string,"produto": string,"saldo": number,"variacao": string
            }[]
                           },
"buscar_vendas_troca":
{ Args: { "p_cliente"?: string,"p_numero"?: number }; Returns: {
              "cliente": string,"criada_em": string,"estado": string,"id": string,"numero": number,"total": number
            }[]
                           },
"cancelar_contagem":
{ Args: { "p_contagem": string }; Returns: undefined
                           },
"cancelar_convite":
{ Args: { "p_convite_id": string }; Returns: undefined
                           },
"cancelar_despesa":
{ Args: { "p_id": string,"p_motivo": string }; Returns: undefined
                           },
"cancelar_entrada":
{ Args: { "p_id": string,"p_motivo": string }; Returns: undefined
                           },
"cancelar_venda":
{ Args: { "p_id": string,"p_motivo": string }; Returns: undefined
                           },
"carrinho_alterar":
{ Args: { "p_item": number,"p_quantidade": number }; Returns: Json
                           },
"carrinho_atual":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"carrinho_descartar":
{ Args: { "p_carrinho": string }; Returns: undefined
                           },
"carrinho_enviar":
{ Args: { "p_referencia"?: string }; Returns: string
                           },
"carrinho_incluir":
{ Args: { "p_quantidade"?: number,"p_variacao": string }; Returns: Json
                           },
"carrinho_limpar":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"carrinho_puxar":
{ Args: { "p_carrinho": string }; Returns: Json
                           },
"carrinhos_enviados":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"central_atencao":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"checklist_ativacao":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"concluir_email":
{ Args: { "p_erro"?: string,"p_id": string,"p_resend_id": string }; Returns: undefined
                           },
"concluir_whatsapp":
{ Args: { "p_erro"?: string,"p_id": number,"p_mensagem_id": string }; Returns: undefined
                           },
"configurar_pdv":
{ Args: { "p": Json }; Returns: undefined
                           },
"convidar":
{ Args: { "p_email": string,"p_papel": string }; Returns: Json
                           },
"dados_aviso_gestor":
{ Args: { "p_ref": string,"p_tipo": string }; Returns: Json
                           },
"decidir_perda":
{ Args: { "p_aprovar": boolean,"p_id": string,"p_motivo_recusa"?: string }; Returns: undefined
                           },
"definir_comissao_padrao":
{ Args: { "p_percentual": number }; Returns: undefined
                           },
"definir_minimo":
{ Args: { "p_minimo": number,"p_variacao": string }; Returns: undefined
                           },
"definir_pin":
{ Args: { "p_pin": string }; Returns: undefined
                           },
"definir_recibo_automatico":
{ Args: { "p_ligado": boolean }; Returns: undefined
                           },
"definir_whatsapp_cliente":
{ Args: { "p_aceita": boolean,"p_cliente": string }; Returns: undefined
                           },
"descadastrar_email":
{ Args: { "p_codigo": string }; Returns: boolean
                           },
"detalhe_troca":
{ Args: { "p_venda": string }; Returns: Json
                           },
"dre":
{ Args: { "p_mes": string }; Returns: Json
                           },
"fechar_caixa":
{ Args: { "p_contado": number }; Returns: Json
                           },
"fechar_comissoes":
{ Args: { "p_mes": string }; Returns: string
                           },
"fechar_contagem":
{ Args: { "p_confirmar": boolean,"p_contagem": string }; Returns: Json
                           },
"fiados_recebidos":
{ Args: { "p_fim": string,"p_ini": string }; Returns: Json
                           },
"fiados_resumo":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"finalizar_venda":
{ Args: { "p": Json }; Returns: Json
                           },
"fornecedores_loja":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"gerar_recorrentes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"gestor_hoje":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"gestor_resumo":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"gestor_venda":
{ Args: { "p_id": string }; Returns: Json
                           },
"gestor_vendas":
{ Args: { "p_dia"?: string }; Returns: Json
                           },
"historico_fiados_cliente":
{ Args: { "p_cliente": string }; Returns: Json
                           },
"importar_catalogo":
{ Args: { "p_arquivo"?: string,"p_confirmar": boolean,"p_linhas": Json }; Returns: Json
                           },
"importar_contagem_inicial":
{ Args: { "p_arquivo"?: string,"p_confirmar": boolean,"p_linhas": Json,"p_local": string }; Returns: Json
                           },
"inscrever_gestor":
{ Args: { "p": Json }; Returns: undefined
                           },
"inscricoes_teste_gestor":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"link_recibo":
{ Args: { "p_devolucao"?: string,"p_tipo": string,"p_venda": string }; Returns: string
                           },
"lista_fiados":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"lojas_resumo_gestor":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"marca_loja":
{ Args: { "p_loja": string }; Returns: Json
                           },
"marcar_vendas_vistas":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"meus_convites":
{ Args: Record<PropertyKey, never>; Returns: {
              "estado": string,"expira_em": string,"id": string,"loja_nome": string,"papel": string
            }[]
                           },
"movimentar_caixa":
{ Args: { "p_motivo": string,"p_tipo": string,"p_valor": number }; Returns: undefined
                           },
"mudar_vencimento_fiado":
{ Args: { "p_fiado": string,"p_motivo": string,"p_vencimento": string }; Returns: undefined
                           },
"pagar_comissao":
{ Args: { "p_data": string,"p_forma": string,"p_mes": string,"p_vendedor": string }; Returns: undefined
                           },
"pagar_despesa":
{ Args: { "p_data": string,"p_forma": string,"p_id": string,"p_saiu_do_caixa"?: boolean,"p_valor": number }; Returns: undefined
                           },
"painel":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"painel_caixa":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"pedir_novo_convite":
{ Args: { "p_convite_id"?: string,"p_token"?: string }; Returns: Json
                           },
"perdoar_fiado":
{ Args: { "p_fiado": string,"p_motivo": string }; Returns: Json
                           },
"preferencias_gestor":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"preparar_email":
{ Args: { "p": Json }; Returns: Json
                           },
"preparar_whatsapp":
{ Args: { "p_venda": string }; Returns: Json
                           },
"produtos_parados":
{ Args: { "p_dias": number }; Returns: {
              "custo": number,"marca": string,"produto": string,"saldo": number,"ultima_entrada": string,"ultima_venda": string,"valor": number,"variacao": string,"variacao_id": string
            }[]
                           },
"receber_fiado":
{ Args: { "p_fiado": string,"p_forma": string,"p_valor": number }; Returns: Json
                           },
"receber_fiados_cliente":
{ Args: { "p_cliente": string,"p_forma": string,"p_valor": number }; Returns: Json
                           },
"recibo_publico":
{ Args: { "p_codigo": string }; Returns: Json
                           },
"reenviar_convite":
{ Args: { "p_convite_id": string }; Returns: Json
                           },
"registrar_avisos_gestor":
{ Args: { "p": Json }; Returns: undefined
                           },
"registrar_cobranca_fiado":
{ Args: { "p_cliente": string }; Returns: undefined
                           },
"registrar_devolucao":
{ Args: { "p": Json }; Returns: Json
                           },
"registrar_entrada":
{ Args: { "p": Json }; Returns: string
                           },
"registrar_leitura":
{ Args: { "p_codigo"?: string,"p_contagem": string,"p_quantidade"?: number,"p_variacao"?: string }; Returns: Json
                           },
"registrar_perda":
{ Args: { "p": Json }; Returns: string
                           },
"registrar_whatsapp":
{ Args: { "p_devolucao"?: string,"p_tipo": string,"p_venda": string }; Returns: undefined
                           },
"relatorio_comprados_juntos":
{ Args: { "p_fim": string,"p_inicio": string,"p_produto"?: string }; Returns: Json
                           },
"relatorio_giro":
{ Args: { "p"?: Json,"p_fim": string,"p_inicio": string }; Returns: Json
                           },
"relatorio_sem_saida":
{ Args: { "p"?: Json,"p_dias": number }; Returns: Json
                           },
"relatorio_valor_estoque":
{ Args: { "p"?: Json }; Returns: Json
                           },
"relatorio_vendas":
{ Args: { "p"?: Json,"p_fim": string,"p_inicio": string }; Returns: Json
                           },
"remover_inscricao_gestor":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"remover_usuario":
{ Args: { "p_vinculo_id": string }; Returns: undefined
                           },
"resumo_caixa":
{ Args: { "p_caixa"?: string }; Returns: Json
                           },
"resumo_comissoes":
{ Args: { "p_mes": string }; Returns: {
              "ativo": boolean,"base": number,"bruto": number,"comissao": number,"descontos": number,"devolucoes": number,"fechado": boolean,"nome": string,"pago_em": string,"percentual": number,"vendas": number,"vendedor_id": string
            }[]
                           },
"resumo_estoque":
{ Args: Record<PropertyKey, never>; Returns: {
              "abaixo_minimo": number,"contado": boolean,"negativos": number,"perdas_pendentes": number,"sem_custo": number,"unidades": number,"valor": number
            }[]
                           },
"salvar_canal_whatsapp":
{ Args: { "p_numero"?: string,"p_situacao": string }; Returns: undefined
                           },
"salvar_categoria":
{ Args: { "p": Json }; Returns: string
                           },
"salvar_cliente":
{ Args: { "p": Json }; Returns: string
                           },
"salvar_despesa":
{ Args: { "p": Json }; Returns: string
                           },
"salvar_kit":
{ Args: { "p": Json }; Returns: string
                           },
"salvar_local":
{ Args: { "p": Json }; Returns: string
                           },
"salvar_marca_loja":
{ Args: { "p_cor": string,"p_destaque": string }; Returns: undefined
                           },
"salvar_preferencias_gestor":
{ Args: { "p": Json }; Returns: undefined
                           },
"salvar_produto":
{ Args: { "p": Json }; Returns: string
                           },
"salvar_recorrente":
{ Args: { "p": Json }; Returns: string
                           },
"salvar_vendedor":
{ Args: { "p": Json }; Returns: string
                           },
"sugestao_recompra":
{ Args: { "p"?: Json,"p_base"?: number,"p_cobertura"?: number }; Returns: Json
                           },
"sugestao_reposicao":
{ Args: { "p_dias"?: number }; Returns: {
              "abaixo_minimo": boolean,"codigo": string,"comprar": number,"fornecedor": string,"marca": string,"minimo": number,"produto": string,"saldo_loja": number,"saldo_outros": number,"sugerido": number,"transferir": number,"ultimo_custo": number,"variacao": string,"variacao_id": string,"vendidos": number
            }[]
                           },
"tenho_pin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"transferir_estoque":
{ Args: { "p_destino": string,"p_origem": string,"p_quantidade": number,"p_variacao": string }; Returns: string
                           },
"trocar_papel":
{ Args: { "p_papel": string,"p_vinculo_id": string }; Returns: undefined
                           },
"trocar_vendedor":
{ Args: { "p_motivo": string,"p_venda": string,"p_vendedor": string }; Returns: undefined
                           },
"uso_email":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"vendas_do_vendedor":
{ Args: { "p_mes": string,"p_vendedor": string }; Returns: {
              "comissao": number,"criada_em": string,"estado": string,"numero": number,"percentual": number,"total": number,"venda_id": string
            }[]
                           },
"vendas_novas":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"vendas_por_produto":
{ Args: { "p_fim": string,"p_inicio": string,"p_marca"?: string,"p_tipo"?: string }; Returns: {
              "custo": number,"devolvidas": number,"marca": string,"produto": string,"quantidade": number,"quantidade_sem_custo": number,"tipo": string,"valor": number,"valor_com_custo": number,"variacao": string,"variacao_id": string
            }[]
                           },
"vendas_recentes":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"vitrine":
{ Args: { "p": Json,"p_pagina"?: number }; Returns: Json
                           },
"webhook_aura":
{ Args: { "p": Json }; Returns: Json
                           },
"webhook_email":
{ Args: { "p_evento": string,"p_resend_id": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
