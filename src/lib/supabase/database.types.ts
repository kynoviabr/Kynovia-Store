
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "categorias_despesa": {
                  Row: {
                    "ativa": boolean,"criada_em": string,"id": string,"loja_id": string,"nome": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ativa"?: boolean,"criada_em"?: string,"id"?: string,"loja_id": string,"nome": string,"tenant_id": string
                  }
                  Update: {
                    "ativa"?: boolean,"criada_em"?: string,"id"?: string,"loja_id"?: string,"nome"?: string,"tenant_id"?: string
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
                },"formas_pagamento": {
                  Row: {
                    "ativa": boolean,"criada_em": string,"id": string,"loja_id": string,"nome": string,"tenant_id": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ativa"?: boolean,"criada_em"?: string,"id"?: string,"loja_id": string,"nome": string,"tenant_id": string,"tipo": string
                  }
                  Update: {
                    "ativa"?: boolean,"criada_em"?: string,"id"?: string,"loja_id"?: string,"nome"?: string,"tenant_id"?: string,"tipo"?: string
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
                    "ativada_em": string | null,"atualizada_em": string,"bairro": string | null,"cep": string | null,"cidade": string | null,"complemento": string | null,"criada_em": string,"documento": string | null,"email_resposta": string | null,"emissao_fiscal_ativa": boolean,"estado": string,"etapa_concluida": number,"id": string,"logo_path": string | null,"logradouro": string | null,"nome": string,"numero": string | null,"remetente_nome": string | null,"telefone": string | null,"tenant_id": string,"tipo_documento": string | null,"uf": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ativada_em"?: string | null,"atualizada_em"?: string,"bairro"?: string | null,"cep"?: string | null,"cidade"?: string | null,"complemento"?: string | null,"criada_em"?: string,"documento"?: string | null,"email_resposta"?: string | null,"emissao_fiscal_ativa"?: boolean,"estado"?: string,"etapa_concluida"?: number,"id"?: string,"logo_path"?: string | null,"logradouro"?: string | null,"nome": string,"numero"?: string | null,"remetente_nome"?: string | null,"telefone"?: string | null,"tenant_id": string,"tipo_documento"?: string | null,"uf"?: string | null
                  }
                  Update: {
                    "ativada_em"?: string | null,"atualizada_em"?: string,"bairro"?: string | null,"cep"?: string | null,"cidade"?: string | null,"complemento"?: string | null,"criada_em"?: string,"documento"?: string | null,"email_resposta"?: string | null,"emissao_fiscal_ativa"?: boolean,"estado"?: string,"etapa_concluida"?: number,"id"?: string,"logo_path"?: string | null,"logradouro"?: string | null,"nome"?: string,"numero"?: string | null,"remetente_nome"?: string | null,"telefone"?: string | null,"tenant_id"?: string,"tipo_documento"?: string | null,"uf"?: string | null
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
"ajustar_estoque":
{ Args: { "p_local": string,"p_motivo": string,"p_quantidade": number,"p_variacao": string }; Returns: number
                           },
"ativar_loja":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"buscar_catalogo":
{ Args: { "p_inicio"?: number,"p_limite"?: number,"p_marca"?: string,"p_situacao"?: string,"p_termo"?: string,"p_tipo"?: string }; Returns: {
              "ativo": boolean,"concentracao": string,"foto_path": string,"genero": string,"id": string,"marca": string,"nome": string,"preco_max": number,"preco_min": number,"tipo": string,"total": number,"variacoes": Json
            }[]
                           },
"buscar_estoque":
{ Args: { "p_inicio"?: number,"p_limite"?: number,"p_marca"?: string,"p_situacao"?: string,"p_termo"?: string,"p_tipo"?: string }; Returns: {
              "ativo": boolean,"codigo": string,"custo": number,"ean": string,"marca": string,"minimo": number,"produto": string,"produto_id": string,"quantidade": number,"saldos": Json,"total": number,"variacao": string,"variacao_id": string
            }[]
                           },
"buscar_variacoes":
{ Args: { "p_limite"?: number,"p_termo": string }; Returns: {
              "codigo": string,"custo": number,"ean": string,"exato": boolean,"id": string,"marca": string,"produto": string,"saldo": number,"variacao": string
            }[]
                           },
"cancelar_contagem":
{ Args: { "p_contagem": string }; Returns: undefined
                           },
"cancelar_convite":
{ Args: { "p_convite_id": string }; Returns: undefined
                           },
"cancelar_entrada":
{ Args: { "p_id": string,"p_motivo": string }; Returns: undefined
                           },
"checklist_ativacao":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"convidar":
{ Args: { "p_email": string,"p_papel": string }; Returns: Json
                           },
"decidir_perda":
{ Args: { "p_aprovar": boolean,"p_id": string,"p_motivo_recusa"?: string }; Returns: undefined
                           },
"definir_minimo":
{ Args: { "p_minimo": number,"p_variacao": string }; Returns: undefined
                           },
"fechar_contagem":
{ Args: { "p_confirmar": boolean,"p_contagem": string }; Returns: Json
                           },
"importar_catalogo":
{ Args: { "p_arquivo"?: string,"p_confirmar": boolean,"p_linhas": Json }; Returns: Json
                           },
"importar_contagem_inicial":
{ Args: { "p_arquivo"?: string,"p_confirmar": boolean,"p_linhas": Json,"p_local": string }; Returns: Json
                           },
"meus_convites":
{ Args: Record<PropertyKey, never>; Returns: {
              "estado": string,"expira_em": string,"id": string,"loja_nome": string,"papel": string
            }[]
                           },
"pedir_novo_convite":
{ Args: { "p_convite_id"?: string,"p_token"?: string }; Returns: Json
                           },
"reenviar_convite":
{ Args: { "p_convite_id": string }; Returns: Json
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
"remover_usuario":
{ Args: { "p_vinculo_id": string }; Returns: undefined
                           },
"resumo_estoque":
{ Args: Record<PropertyKey, never>; Returns: {
              "abaixo_minimo": number,"contado": boolean,"negativos": number,"perdas_pendentes": number,"sem_custo": number,"unidades": number,"valor": number
            }[]
                           },
"salvar_local":
{ Args: { "p": Json }; Returns: string
                           },
"salvar_produto":
{ Args: { "p": Json }; Returns: string
                           },
"transferir_estoque":
{ Args: { "p_destino": string,"p_origem": string,"p_quantidade": number,"p_variacao": string }; Returns: string
                           },
"trocar_papel":
{ Args: { "p_papel": string,"p_vinculo_id": string }; Returns: undefined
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
