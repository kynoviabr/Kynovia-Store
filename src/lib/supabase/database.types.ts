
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
"ativar_loja":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"cancelar_convite":
{ Args: { "p_convite_id": string }; Returns: undefined
                           },
"checklist_ativacao":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"convidar":
{ Args: { "p_email": string,"p_papel": string }; Returns: Json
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
"remover_usuario":
{ Args: { "p_vinculo_id": string }; Returns: undefined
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
