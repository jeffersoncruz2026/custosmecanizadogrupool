export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      cavalos_mecanicos: {
        Row: {
          codigo: string
          criado_em: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          criado_em?: string
        }
        Update: {
          codigo?: string
          criado_em?: string
        }
        Relationships: []
      }
      competencias: {
        Row: {
          ano: number
          id: string
          importado_em: string
          mes: number
        }
        ComputedFields: never
        Insert: {
          ano: number
          id?: string
          importado_em?: string
          mes: number
        }
        Update: {
          ano?: number
          id?: string
          importado_em?: string
          mes?: number
        }
        Relationships: []
      }
      contas_por_complemento: {
        Row: {
          criado_em: string
          descricao_contabil: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          descricao_contabil: string
        }
        Update: {
          criado_em?: string
          descricao_contabil?: string
        }
        Relationships: []
      }
      custos_lancamentos: {
        Row: {
          codigo: string | null
          codtmv: string | null
          codund: string | null
          coligada: string | null
          competencia_id: string
          complemento: string | null
          conta_contabil: string | null
          data: string | null
          descricao_contabil: string
          documento: string | null
          excluir_calculo: boolean
          grupo_contabil: string | null
          historico: string | null
          id: string
          idpartida: string | null
          nomecusto: string | null
          nomeproduto: string | null
          quantidade: number
          saldo: number
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          codtmv?: string | null
          codund?: string | null
          coligada?: string | null
          competencia_id: string
          complemento?: string | null
          conta_contabil?: string | null
          data?: string | null
          descricao_contabil?: string
          documento?: string | null
          excluir_calculo?: boolean
          grupo_contabil?: string | null
          historico?: string | null
          id?: string
          idpartida?: string | null
          nomecusto?: string | null
          nomeproduto?: string | null
          quantidade?: number
          saldo?: number
          valor_unitario?: number
        }
        Update: {
          codigo?: string | null
          codtmv?: string | null
          codund?: string | null
          coligada?: string | null
          competencia_id?: string
          complemento?: string | null
          conta_contabil?: string | null
          data?: string | null
          descricao_contabil?: string
          documento?: string | null
          excluir_calculo?: boolean
          grupo_contabil?: string | null
          historico?: string | null
          id?: string
          idpartida?: string | null
          nomecusto?: string | null
          nomeproduto?: string | null
          quantidade?: number
          saldo?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "custos_lancamentos_competencia_id_fkey"
            columns: ["competencia_id"]
            isOneToOne: false
            referencedRelation: "competencias"
            referencedColumns: ["id"]
          },
        ]
      }
      mapa_unidades: {
        Row: {
          tipo: string
          unidade: string
        }
        ComputedFields: never
        Insert: {
          tipo: string
          unidade: string
        }
        Update: {
          tipo?: string
          unidade?: string
        }
        Relationships: []
      }
      maquinas_movimento: {
        Row: {
          codigo: string
          codigo_original: string
          competencia_id: string
          id: string
          maquina: string | null
          quantidade: number
          tipo: string | null
          unidade: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          codigo_original: string
          competencia_id: string
          id?: string
          maquina?: string | null
          quantidade?: number
          tipo?: string | null
          unidade: string
        }
        Update: {
          codigo?: string
          codigo_original?: string
          competencia_id?: string
          id?: string
          maquina?: string | null
          quantidade?: number
          tipo?: string | null
          unidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "maquinas_movimento_competencia_id_fkey"
            columns: ["competencia_id"]
            isOneToOne: false
            referencedRelation: "competencias"
            referencedColumns: ["id"]
          },
        ]
      }
      parametros: {
        Row: {
          chave: string
          valor: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          valor: string
        }
        Update: {
          chave?: string
          valor?: string
        }
        Relationships: []
      }
      semirreboques: {
        Row: {
          codigo: string
          criado_em: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          criado_em?: string
        }
        Update: {
          codigo?: string
          criado_em?: string
        }
        Relationships: []
      }
      vinculo_manual: {
        Row: {
          codigo_custo: string
          codigo_km: string
          id: string
          observacao: string | null
        }
        ComputedFields: never
        Insert: {
          codigo_custo: string
          codigo_km: string
          id?: string
          observacao?: string | null
        }
        Update: {
          codigo_custo?: string
          codigo_km?: string
          id?: string
          observacao?: string | null
        }
        Relationships: []
      }
      visao_coluna_itens: {
        Row: {
          descricao_contabil: string
          id: string
          visao_coluna_id: string
        }
        ComputedFields: never
        Insert: {
          descricao_contabil: string
          id?: string
          visao_coluna_id: string
        }
        Update: {
          descricao_contabil?: string
          id?: string
          visao_coluna_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visao_coluna_itens_visao_coluna_id_fkey"
            columns: ["visao_coluna_id"]
            isOneToOne: false
            referencedRelation: "visao_colunas"
            referencedColumns: ["id"]
          },
        ]
      }
      visao_colunas: {
        Row: {
          id: string
          nome_coluna: string
          ordem: number
          visao_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nome_coluna: string
          ordem?: number
          visao_id: string
        }
        Update: {
          id?: string
          nome_coluna?: string
          ordem?: number
          visao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visao_colunas_visao_id_fkey"
            columns: ["visao_id"]
            isOneToOne: false
            referencedRelation: "visoes"
            referencedColumns: ["id"]
          },
        ]
      }
      visoes: {
        Row: {
          criado_em: string
          id: string
          nome: string
          padrao: boolean
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          id?: string
          nome: string
          padrao?: boolean
        }
        Update: {
          criado_em?: string
          id?: string
          nome?: string
          padrao?: boolean
        }
        Relationships: []
      }
    }
    Views: {
      v_complementos: {
        Row: {
          complemento: string | null
          descricao_contabil: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_custos_agregados: {
        Row: {
          codigo: string | null
          coligada: string | null
          competencia_id: string | null
          complemento: string | null
          descricao_contabil: string | null
          excluir_calculo: boolean | null
          linhas: number | null
          litros: number | null
          valor: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "custos_lancamentos_competencia_id_fkey"
            columns: ["competencia_id"]
            isOneToOne: false
            referencedRelation: "competencias"
            referencedColumns: ["id"]
          },
        ]
      }
      v_custos_por_maquina: {
        Row: {
          codigo: string | null
          coligada: string | null
          competencia_id: string | null
          linhas: number | null
          litros: number | null
          nomecusto: string | null
          valor: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "custos_lancamentos_competencia_id_fkey"
            columns: ["competencia_id"]
            isOneToOne: false
            referencedRelation: "competencias"
            referencedColumns: ["id"]
          },
        ]
      }
      v_descricoes: {
        Row: {
          descricao_contabil: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_patrimonios: {
        Row: {
          codigo: string | null
          nome: string | null
          tipo: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_rateios: {
        Row: {
          coligada: string | null
          competencia_id: string | null
          linhas: number | null
          nomecusto: string | null
          valor: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "custos_lancamentos_competencia_id_fkey"
            columns: ["competencia_id"]
            isOneToOne: false
            referencedRelation: "competencias"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      definir_visao_padrao: { Args: { p_id: string }; Returns: undefined }
      ler_analise: { Args: { p_competencia: string }; Returns: Json }
      ler_evolucao: { Args: Record<PropertyKey, never>; Returns: Json }
      ler_rateio_reboque: {
        Args: { p_coligada?: string; p_competencias: string[] }
        Returns: Json
      }
      normalizar_complemento: { Args: { c: string }; Returns: string }
      salvar_visao: {
        Args: { p_colunas: Json; p_id: string; p_nome: string }
        Returns: string
      }
      sem_acento: { Args: { t: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
