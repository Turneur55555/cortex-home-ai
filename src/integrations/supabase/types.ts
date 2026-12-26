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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          created_at: string | null
          description: string | null
          diff: Json | null
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
          user_email: string | null
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string | null
          description?: string | null
          diff?: Json | null
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
          user_email?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          description?: string | null
          diff?: Json | null
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
          user_email?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      affiliations_mutuelle: {
        Row: {
          cle: string
          couvert: boolean
          date_naissance: string | null
          date_sortie: string | null
          etablissement: string | null
          etablissements: string | null
          id: string
          matricule: string | null
          motif_dispense: string | null
          motif_sortie: string | null
          nom: string | null
          num_ss: string | null
          prenom: string | null
          sirets: string | null
          statut: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cle: string
          couvert?: boolean
          date_naissance?: string | null
          date_sortie?: string | null
          etablissement?: string | null
          etablissements?: string | null
          id?: string
          matricule?: string | null
          motif_dispense?: string | null
          motif_sortie?: string | null
          nom?: string | null
          num_ss?: string | null
          prenom?: string | null
          sirets?: string | null
          statut: string
          updated_at?: string
        }
        Update: {
          cle?: string
          couvert?: boolean
          date_naissance?: string | null
          date_sortie?: string | null
          etablissement?: string | null
          etablissements?: string | null
          id?: string
          matricule?: string | null
          motif_dispense?: string | null
          motif_sortie?: string | null
          nom?: string | null
          num_ss?: string | null
          prenom?: string | null
          sirets?: string | null
          statut?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_cache: {
        Row: {
          cache_key: string
          created_at: string
          expires_at: string
          function_name: string
          id: string
          result: NonNullable<Json>
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          expires_at: string
          function_name: string
          id?: string
          result: NonNullable<Json>
          user_id?: string | null
        }
        Update: {
          cache_key?: string
          created_at?: string
          expires_at?: string
          function_name?: string
          id?: string
          result?: NonNullable<Json>
          user_id?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      arrets_maladie: {
        Row: {
          created_at: string
          date_debut: string
          date_fin: string | null
          dossier_id: string
          id: string
          salarie_nom: string
          statut: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_debut: string
          date_fin?: string | null
          dossier_id: string
          id?: string
          salarie_nom: string
          statut?: string
          type?: string
        }
        Update: {
          created_at?: string
          date_debut?: string
          date_fin?: string | null
          dossier_id?: string
          id?: string
          salarie_nom?: string
          statut?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "arrets_maladie_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      body_photo_analyses: {
        Row: {
          back_path: string | null
          body_tracking_id: string
          created_at: string
          engine_version: string
          front_path: string
          id: string
          max_percent: number
          min_percent: number
          reference_percent: number
          side_path: string
          status: string
          user_id: string
          warnings: string[]
        }
        ComputedFields: never
        Insert: {
          back_path?: string | null
          body_tracking_id: string
          created_at?: string
          engine_version: string
          front_path: string
          id?: string
          max_percent: number
          min_percent: number
          reference_percent: number
          side_path: string
          status?: string
          user_id: string
          warnings?: string[]
        }
        Update: {
          back_path?: string | null
          body_tracking_id?: string
          created_at?: string
          engine_version?: string
          front_path?: string
          id?: string
          max_percent?: number
          min_percent?: number
          reference_percent?: number
          side_path?: string
          status?: string
          user_id?: string
          warnings?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "body_photo_analyses_body_tracking_id_fkey"
            columns: ["body_tracking_id"]
            isOneToOne: false
            referencedRelation: "body_tracking"
            referencedColumns: ["id"]
          },
        ]
      }
      body_tracking: {
        Row: {
          body_fat: number | null
          body_fat_formula: string | null
          body_fat_height_cm: number | null
          body_fat_max_percent: number | null
          body_fat_method: string | null
          body_fat_min_percent: number | null
          body_fat_sex: string | null
          chest: number | null
          created_at: string
          date: string
          hips: number | null
          id: string
          left_arm: number | null
          left_thigh: number | null
          muscle_mass: number | null
          neck: number | null
          notes: string | null
          right_arm: number | null
          right_thigh: number | null
          source_document_id: string | null
          user_id: string
          waist: number | null
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          body_fat?: number | null
          body_fat_formula?: string | null
          body_fat_height_cm?: number | null
          body_fat_max_percent?: number | null
          body_fat_method?: string | null
          body_fat_min_percent?: number | null
          body_fat_sex?: string | null
          chest?: number | null
          created_at?: string
          date: string
          hips?: number | null
          id?: string
          left_arm?: number | null
          left_thigh?: number | null
          muscle_mass?: number | null
          neck?: number | null
          notes?: string | null
          right_arm?: number | null
          right_thigh?: number | null
          source_document_id?: string | null
          user_id: string
          waist?: number | null
          weight?: number | null
        }
        Update: {
          body_fat?: number | null
          body_fat_formula?: string | null
          body_fat_height_cm?: number | null
          body_fat_max_percent?: number | null
          body_fat_method?: string | null
          body_fat_min_percent?: number | null
          body_fat_sex?: string | null
          chest?: number | null
          created_at?: string
          date?: string
          hips?: number | null
          id?: string
          left_arm?: number | null
          left_thigh?: number | null
          muscle_mass?: number | null
          neck?: number | null
          notes?: string | null
          right_arm?: number | null
          right_thigh?: number | null
          source_document_id?: string | null
          user_id?: string
          waist?: number | null
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "body_tracking_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      books: {
        Row: {
          author: string | null
          cover_path: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          external_id: string | null
          finished_on: string | null
          genre: string | null
          id: string
          isbn: string | null
          pages: number | null
          published_year: number | null
          rating: number | null
          review: string | null
          series: string | null
          started_on: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
          volume: number | null
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          cover_path?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          external_id?: string | null
          finished_on?: string | null
          genre?: string | null
          id?: string
          isbn?: string | null
          pages?: number | null
          published_year?: number | null
          rating?: number | null
          review?: string | null
          series?: string | null
          started_on?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
          volume?: number | null
        }
        Update: {
          author?: string | null
          cover_path?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          external_id?: string | null
          finished_on?: string | null
          genre?: string | null
          id?: string
          isbn?: string | null
          pages?: number | null
          published_year?: number | null
          rating?: number | null
          review?: string | null
          series?: string | null
          started_on?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
          volume?: number | null
        }
        Relationships: []
      }
      ca_praticiens: {
        Row: {
          ca: number | null
          centre: string
          cle: string
          id: string
          periode: string
          perte_profit: number | null
          praticien: string | null
          rpps: string
          specialite: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ca?: number | null
          centre: string
          cle: string
          id?: string
          periode: string
          perte_profit?: number | null
          praticien?: string | null
          rpps: string
          specialite?: string | null
          updated_at?: string
        }
        Update: {
          ca?: number | null
          centre?: string
          cle?: string
          id?: string
          periode?: string
          perte_profit?: number | null
          praticien?: string | null
          rpps?: string
          specialite?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      calorie_goal_adjustments: {
        Row: {
          applied_calories: number
          created_at: string
          goal: string | null
          id: string
          mode: string
          previous_calories: number | null
          reason: string | null
          recommended_calories: number | null
          reference_source: string | null
          reference_tdee_kcal: number | null
          target_rate: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          applied_calories: number
          created_at?: string
          goal?: string | null
          id?: string
          mode: string
          previous_calories?: number | null
          reason?: string | null
          recommended_calories?: number | null
          reference_source?: string | null
          reference_tdee_kcal?: number | null
          target_rate?: string | null
          user_id: string
        }
        Update: {
          applied_calories?: number
          created_at?: string
          goal?: string | null
          id?: string
          mode?: string
          previous_calories?: number | null
          reason?: string | null
          recommended_calories?: number | null
          reference_source?: string | null
          reference_tdee_kcal?: number | null
          target_rate?: string | null
          user_id?: string
        }
        Relationships: []
      }
      contrats: {
        Row: {
          created_at: string
          date_debut: string
          date_fin: string | null
          dossier_id: string
          id: string
          salaire_brut: number
          salarie_nom: string
          statut: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_debut: string
          date_fin?: string | null
          dossier_id: string
          id?: string
          salaire_brut: number
          salarie_nom: string
          statut?: string
          type: string
        }
        Update: {
          created_at?: string
          date_debut?: string
          date_fin?: string | null
          dossier_id?: string
          id?: string
          salaire_brut?: number
          salarie_nom?: string
          statut?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "contrats_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      controle_lignes: {
        Row: {
          acompte: number | null
          anomalies: NonNullable<Json>
          brut: number | null
          ca: number | null
          categorie: string | null
          centre: string | null
          charges: number | null
          commentaire: string | null
          created_at: string
          date_entree: string | null
          date_naissance: string | null
          date_sortie: string | null
          emploi: string | null
          heures_m: number | null
          heures_m1: number | null
          heures_reel: number | null
          id: string
          import_id: string
          matricule: string
          ms_hors_ts: number | null
          mutuelle_m: number | null
          mutuelle_m1: number | null
          net: number | null
          num_ss: string | null
          pas: number | null
          pct_specifique: number | null
          periode: string | null
          rpps: string | null
          salaire_m: number | null
          salaire_m1: number | null
          salarie: string | null
          siret: string | null
          taux_m: number | null
          taux_m1: number | null
          type_contrat: string | null
        }
        ComputedFields: never
        Insert: {
          acompte?: number | null
          anomalies?: NonNullable<Json>
          brut?: number | null
          ca?: number | null
          categorie?: string | null
          centre?: string | null
          charges?: number | null
          commentaire?: string | null
          created_at?: string
          date_entree?: string | null
          date_naissance?: string | null
          date_sortie?: string | null
          emploi?: string | null
          heures_m?: number | null
          heures_m1?: number | null
          heures_reel?: number | null
          id?: string
          import_id: string
          matricule: string
          ms_hors_ts?: number | null
          mutuelle_m?: number | null
          mutuelle_m1?: number | null
          net?: number | null
          num_ss?: string | null
          pas?: number | null
          pct_specifique?: number | null
          periode?: string | null
          rpps?: string | null
          salaire_m?: number | null
          salaire_m1?: number | null
          salarie?: string | null
          siret?: string | null
          taux_m?: number | null
          taux_m1?: number | null
          type_contrat?: string | null
        }
        Update: {
          acompte?: number | null
          anomalies?: NonNullable<Json>
          brut?: number | null
          ca?: number | null
          categorie?: string | null
          centre?: string | null
          charges?: number | null
          commentaire?: string | null
          created_at?: string
          date_entree?: string | null
          date_naissance?: string | null
          date_sortie?: string | null
          emploi?: string | null
          heures_m?: number | null
          heures_m1?: number | null
          heures_reel?: number | null
          id?: string
          import_id?: string
          matricule?: string
          ms_hors_ts?: number | null
          mutuelle_m?: number | null
          mutuelle_m1?: number | null
          net?: number | null
          num_ss?: string | null
          pas?: number | null
          pct_specifique?: number | null
          periode?: string | null
          rpps?: string | null
          salaire_m?: number | null
          salaire_m1?: number | null
          salarie?: string | null
          siret?: string | null
          taux_m?: number | null
          taux_m1?: number | null
          type_contrat?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "controle_lignes_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      cortex_ascensions: {
        Row: {
          created_at: string
          id: string
          previous_tier_index: number | null
          tier_index: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          previous_tier_index?: number | null
          tier_index: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          previous_tier_index?: number | null
          tier_index?: number
          user_id?: string
        }
        Relationships: []
      }
      cp_controles: {
        Row: {
          commentaire: string | null
          created_at: string
          created_by: string | null
          ecart_global: number | null
          fichier: string
          file_type: string
          id: string
          import_id: string | null
          masse_salariale: number | null
          nb_anomalies: number
          nb_critiques: number
          nb_salaries: number
          periode: string | null
          periode_label: string | null
          resultat: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commentaire?: string | null
          created_at?: string
          created_by?: string | null
          ecart_global?: number | null
          fichier: string
          file_type?: string
          id?: string
          import_id?: string | null
          masse_salariale?: number | null
          nb_anomalies?: number
          nb_critiques?: number
          nb_salaries?: number
          periode?: string | null
          periode_label?: string | null
          resultat?: string
          updated_at?: string
        }
        Update: {
          commentaire?: string | null
          created_at?: string
          created_by?: string | null
          ecart_global?: number | null
          fichier?: string
          file_type?: string
          id?: string
          import_id?: string | null
          masse_salariale?: number | null
          nb_anomalies?: number
          nb_critiques?: number
          nb_salaries?: number
          periode?: string | null
          periode_label?: string | null
          resultat?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cp_controles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cp_controles_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: true
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      cp_historique: {
        Row: {
          created_by: string | null
          id: string
          period: string
          sans_mutuelle: NonNullable<Json>
          saved_at: string
          taux_problemes: NonNullable<Json>
          total_anomalies: number
          total_salaries: number
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          id?: string
          period: string
          sans_mutuelle?: NonNullable<Json>
          saved_at?: string
          taux_problemes?: NonNullable<Json>
          total_anomalies?: number
          total_salaries?: number
        }
        Update: {
          created_by?: string | null
          id?: string
          period?: string
          sans_mutuelle?: NonNullable<Json>
          saved_at?: string
          taux_problemes?: NonNullable<Json>
          total_anomalies?: number
          total_salaries?: number
        }
        Relationships: [
          {
            foreignKeyName: "cp_historique_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_activity: {
        Row: {
          active_calories: number | null
          avg_hr: number | null
          created_at: string
          date: string
          distance_m: number | null
          hrv_ms: number | null
          id: string
          max_hr: number | null
          resting_hr: number | null
          source: string
          steps: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_calories?: number | null
          avg_hr?: number | null
          created_at?: string
          date: string
          distance_m?: number | null
          hrv_ms?: number | null
          id?: string
          max_hr?: number | null
          resting_hr?: number | null
          source?: string
          steps?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active_calories?: number | null
          avg_hr?: number | null
          created_at?: string
          date?: string
          distance_m?: number | null
          hrv_ms?: number | null
          id?: string
          max_hr?: number | null
          resting_hr?: number | null
          source?: string
          steps?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      data_backups: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      disciplines: {
        Row: {
          accent_class: string
          created_at: string
          icon: string
          id: string
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          accent_class: string
          created_at?: string
          icon: string
          id: string
          label: string
          sort_order?: number
        }
        Update: {
          accent_class?: string
          created_at?: string
          icon?: string
          id?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      documents: {
        Row: {
          alerts: Json | null
          created_at: string
          extracted_items: NonNullable<Json>
          id: string
          key_insights: Json | null
          module: string
          name: string
          storage_path: string
          summary: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alerts?: Json | null
          created_at?: string
          extracted_items?: NonNullable<Json>
          id?: string
          key_insights?: Json | null
          module: string
          name: string
          storage_path: string
          summary?: string | null
          user_id: string
        }
        Update: {
          alerts?: Json | null
          created_at?: string
          extracted_items?: NonNullable<Json>
          id?: string
          key_insights?: Json | null
          module?: string
          name?: string
          storage_path?: string
          summary?: string | null
          user_id?: string
        }
        Relationships: []
      }
      dossier_documents: {
        Row: {
          categorie: string | null
          created_at: string | null
          dossier_id: string | null
          id: string
          nom: string
          storage_path: string
          taille: number | null
          type_mime: string | null
        }
        ComputedFields: never
        Insert: {
          categorie?: string | null
          created_at?: string | null
          dossier_id?: string | null
          id?: string
          nom: string
          storage_path: string
          taille?: number | null
          type_mime?: string | null
        }
        Update: {
          categorie?: string | null
          created_at?: string | null
          dossier_id?: string | null
          id?: string
          nom?: string
          storage_path?: string
          taille?: number | null
          type_mime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dossier_documents_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      dossiers: {
        Row: {
          created_at: string
          id: string
          nb_salaries: number
          nom: string
          priorite: string
          prochaine_echeance: string | null
          progression: number
          responsable_id: string | null
          siret: string | null
          statut: string
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nb_salaries?: number
          nom: string
          priorite?: string
          prochaine_echeance?: string | null
          progression?: number
          responsable_id?: string | null
          siret?: string | null
          statut?: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nb_salaries?: number
          nom?: string
          priorite?: string
          prochaine_echeance?: string | null
          progression?: number
          responsable_id?: string | null
          siret?: string | null
          statut?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dossiers_responsable_id_fkey"
            columns: ["responsable_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dsn: {
        Row: {
          created_at: string
          date_depot: string | null
          date_limite: string
          dossier_id: string
          id: string
          periode: string
          statut: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_depot?: string | null
          date_limite: string
          dossier_id: string
          id?: string
          periode: string
          statut?: string
          type?: string
        }
        Update: {
          created_at?: string
          date_depot?: string | null
          date_limite?: string
          dossier_id?: string
          id?: string
          periode?: string
          statut?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "dsn_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      echeances: {
        Row: {
          created_at: string
          date_echeance: string
          dossier_id: string | null
          id: string
          montant: number | null
          statut: string
          titre: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_echeance: string
          dossier_id?: string | null
          id?: string
          montant?: number | null
          statut?: string
          titre: string
          type?: string
        }
        Update: {
          created_at?: string
          date_echeance?: string
          dossier_id?: string | null
          id?: string
          montant?: number | null
          statut?: string
          titre?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "echeances_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      error_logs: {
        Row: {
          col: number | null
          context: Json | null
          created_at: string
          id: string
          level: string
          line: number | null
          message: string
          route: string | null
          source: string | null
          stack: string | null
          support_id: string
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          col?: number | null
          context?: Json | null
          created_at?: string
          id?: string
          level?: string
          line?: number | null
          message: string
          route?: string | null
          source?: string | null
          stack?: string | null
          support_id: string
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          col?: number | null
          context?: Json | null
          created_at?: string
          id?: string
          level?: string
          line?: number | null
          message?: string
          route?: string | null
          source?: string | null
          stack?: string | null
          support_id?: string
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      exercise_dataset_candidates: {
        Row: {
          candidate_exercise_reference_id: string | null
          created_at: string
          dataset_exercise_id: string
          dataset_name: string
          dataset_payload: NonNullable<Json>
          dataset_source: string
          id: string
          match_reasons: Json | null
          match_score: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          candidate_exercise_reference_id?: string | null
          created_at?: string
          dataset_exercise_id: string
          dataset_name: string
          dataset_payload: NonNullable<Json>
          dataset_source: string
          id?: string
          match_reasons?: Json | null
          match_score?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          candidate_exercise_reference_id?: string | null
          created_at?: string
          dataset_exercise_id?: string
          dataset_name?: string
          dataset_payload?: NonNullable<Json>
          dataset_source?: string
          id?: string
          match_reasons?: Json | null
          match_score?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_dataset_candidates_candidate_exercise_reference_i_fkey"
            columns: ["candidate_exercise_reference_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_families: {
        Row: {
          category: string | null
          created_at: string
          discipline_id: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          discipline_id?: string
          id?: string
          name: string
        }
        Update: {
          category?: string | null
          created_at?: string
          discipline_id?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      exercise_history: {
        Row: {
          exercise_name: string
          id: string
          last_reps: number | null
          last_sets: number | null
          last_used_at: string
          last_weight: number | null
          usage_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          exercise_name: string
          id?: string
          last_reps?: number | null
          last_sets?: number | null
          last_used_at?: string
          last_weight?: number | null
          usage_count?: number
          user_id: string
        }
        Update: {
          exercise_name?: string
          id?: string
          last_reps?: number | null
          last_sets?: number | null
          last_used_at?: string
          last_weight?: number | null
          usage_count?: number
          user_id?: string
        }
        Relationships: []
      }
      exercise_media: {
        Row: {
          attribution: string | null
          created_at: string
          exercise_reference_id: string
          id: string
          is_primary: boolean
          media_type: string
          sort_order: number
          source: string
          storage_path: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          attribution?: string | null
          created_at?: string
          exercise_reference_id: string
          id?: string
          is_primary?: boolean
          media_type: string
          sort_order?: number
          source?: string
          storage_path?: string | null
          url?: string | null
        }
        Update: {
          attribution?: string | null
          created_at?: string
          exercise_reference_id?: string
          id?: string
          is_primary?: boolean
          media_type?: string
          sort_order?: number
          source?: string
          storage_path?: string | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercise_media_exercise_reference_id_fkey"
            columns: ["exercise_reference_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_merge_log: {
        Row: {
          affected_exercise_ids: string[]
          affected_illustration_ids: string[]
          affected_media_ids: string[]
          affected_workout_segment_ids: string[]
          archived_exercise_id: string
          before_archived_state: NonNullable<Json>
          before_kept_state: NonNullable<Json>
          id: string
          kept_exercise_id: string
          notes: string | null
          performed_at: string
          performed_by: string | null
          undone_at: string | null
        }
        ComputedFields: never
        Insert: {
          affected_exercise_ids?: string[]
          affected_illustration_ids?: string[]
          affected_media_ids?: string[]
          affected_workout_segment_ids?: string[]
          archived_exercise_id: string
          before_archived_state: NonNullable<Json>
          before_kept_state: NonNullable<Json>
          id?: string
          kept_exercise_id: string
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          undone_at?: string | null
        }
        Update: {
          affected_exercise_ids?: string[]
          affected_illustration_ids?: string[]
          affected_media_ids?: string[]
          affected_workout_segment_ids?: string[]
          archived_exercise_id?: string
          before_archived_state?: NonNullable<Json>
          before_kept_state?: NonNullable<Json>
          id?: string
          kept_exercise_id?: string
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          undone_at?: string | null
        }
        Relationships: []
      }
      exercise_reference: {
        Row: {
          aliases: string[] | null
          archived_at: string | null
          category: string | null
          config: Json | null
          created_at: string | null
          created_by: string | null
          dataset_exercise_id: string | null
          dataset_source: string | null
          dataset_synced_at: string | null
          description: string | null
          discipline_id: string
          family_id: string | null
          id: string
          is_active: boolean
          media: Json | null
          merged_at: string | null
          merged_into_id: string | null
          name: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          aliases?: string[] | null
          archived_at?: string | null
          category?: string | null
          config?: Json | null
          created_at?: string | null
          created_by?: string | null
          dataset_exercise_id?: string | null
          dataset_source?: string | null
          dataset_synced_at?: string | null
          description?: string | null
          discipline_id: string
          family_id?: string | null
          id?: string
          is_active?: boolean
          media?: Json | null
          merged_at?: string | null
          merged_into_id?: string | null
          name: string
          sort_order?: number | null
        }
        Update: {
          aliases?: string[] | null
          archived_at?: string | null
          category?: string | null
          config?: Json | null
          created_at?: string | null
          created_by?: string | null
          dataset_exercise_id?: string | null
          dataset_source?: string | null
          dataset_synced_at?: string | null
          description?: string | null
          discipline_id?: string
          family_id?: string | null
          id?: string
          is_active?: boolean
          media?: Json | null
          merged_at?: string | null
          merged_into_id?: string | null
          name?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exercise_reference_discipline_id_fkey"
            columns: ["discipline_id"]
            isOneToOne: false
            referencedRelation: "disciplines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_reference_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "exercise_families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_reference_merged_into_id_fkey"
            columns: ["merged_into_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_reference_import_backup: {
        Row: {
          exercise_reference_id: string
          id: string
          row_data: NonNullable<Json>
          run_id: string
          taken_at: string
        }
        ComputedFields: never
        Insert: {
          exercise_reference_id: string
          id?: string
          row_data: NonNullable<Json>
          run_id: string
          taken_at?: string
        }
        Update: {
          exercise_reference_id?: string
          id?: string
          row_data?: NonNullable<Json>
          run_id?: string
          taken_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_reference_import_backup_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference_import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_reference_import_created: {
        Row: {
          created_at: string
          exercise_reference_id: string
          id: string
          run_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_reference_id: string
          id?: string
          run_id: string
        }
        Update: {
          created_at?: string
          exercise_reference_id?: string
          id?: string
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_reference_import_created_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference_import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_reference_import_runs: {
        Row: {
          completed_at: string | null
          dataset_source: string
          id: string
          notes: string | null
          records_auto_merged: number | null
          records_created: number | null
          records_queued_for_review: number | null
          records_total: number | null
          rolled_back_at: string | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          dataset_source: string
          id: string
          notes?: string | null
          records_auto_merged?: number | null
          records_created?: number | null
          records_queued_for_review?: number | null
          records_total?: number | null
          rolled_back_at?: string | null
          started_at?: string
        }
        Update: {
          completed_at?: string | null
          dataset_source?: string
          id?: string
          notes?: string | null
          records_auto_merged?: number | null
          records_created?: number | null
          records_queued_for_review?: number | null
          records_total?: number | null
          rolled_back_at?: string | null
          started_at?: string
        }
        Relationships: []
      }
      exercise_sets: {
        Row: {
          completed: boolean
          created_at: string
          duration_seconds: number | null
          exercise_id: string
          id: string
          notes: string | null
          reps: number | null
          rest_seconds: number | null
          set_number: number
          tempo: string | null
          updated_at: string
          user_id: string
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          duration_seconds?: number | null
          exercise_id: string
          id?: string
          notes?: string | null
          reps?: number | null
          rest_seconds?: number | null
          set_number: number
          tempo?: string | null
          updated_at?: string
          user_id: string
          weight?: number | null
        }
        Update: {
          completed?: boolean
          created_at?: string
          duration_seconds?: number | null
          exercise_id?: string
          id?: string
          notes?: string | null
          reps?: number | null
          rest_seconds?: number | null
          set_number?: number
          tempo?: string | null
          updated_at?: string
          user_id?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exercise_sets_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_similarity_pairs: {
        Row: {
          computed_at: string
          exercise_id_a: string
          exercise_id_b: string
          id: string
          reasons: Json | null
          score: number
          status: string
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          exercise_id_a: string
          exercise_id_b: string
          id?: string
          reasons?: Json | null
          score: number
          status?: string
        }
        Update: {
          computed_at?: string
          exercise_id_a?: string
          exercise_id_b?: string
          id?: string
          reasons?: Json | null
          score?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_similarity_pairs_exercise_id_a_fkey"
            columns: ["exercise_id_a"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercise_similarity_pairs_exercise_id_b_fkey"
            columns: ["exercise_id_b"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          created_at: string
          exercise_reference_id: string | null
          id: string
          image_path: string | null
          muscle_groups: string[] | null
          name: string
          notes: string | null
          position: number
          reps: number | null
          sets: number | null
          superset_group: number | null
          updated_at: string
          user_id: string
          weight: number | null
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_reference_id?: string | null
          id?: string
          image_path?: string | null
          muscle_groups?: string[] | null
          name: string
          notes?: string | null
          position?: number
          reps?: number | null
          sets?: number | null
          superset_group?: number | null
          updated_at?: string
          user_id: string
          weight?: number | null
          workout_id: string
        }
        Update: {
          created_at?: string
          exercise_reference_id?: string | null
          id?: string
          image_path?: string | null
          muscle_groups?: string[] | null
          name?: string
          notes?: string | null
          position?: number
          reps?: number | null
          sets?: number | null
          superset_group?: number | null
          updated_at?: string
          user_id?: string
          weight?: number | null
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercises_exercise_reference_id_fkey"
            columns: ["exercise_reference_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      food_barcodes: {
        Row: {
          barcode: string
          created_at: string
          food_id: string
        }
        ComputedFields: never
        Insert: {
          barcode: string
          created_at?: string
          food_id: string
        }
        Update: {
          barcode?: string
          created_at?: string
          food_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_barcodes_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      food_custom_foods: {
        Row: {
          brand: string | null
          calories: number | null
          carbs: number | null
          created_at: string
          default_serving_grams: number | null
          fats: number | null
          food_id: string | null
          id: string
          name: string
          proteins: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          calories?: number | null
          carbs?: number | null
          created_at?: string
          default_serving_grams?: number | null
          fats?: number | null
          food_id?: string | null
          id?: string
          name: string
          proteins?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          brand?: string | null
          calories?: number | null
          carbs?: number | null
          created_at?: string
          default_serving_grams?: number | null
          fats?: number | null
          food_id?: string | null
          id?: string
          name?: string
          proteins?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_custom_foods_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      food_favorites: {
        Row: {
          created_at: string
          food_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          food_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          food_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_favorites_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      food_preferences: {
        Row: {
          allergies: string[]
          created_at: string
          foods_to_avoid: string[]
          goal: string | null
          no_meat_dairy_mix: boolean
          other_rules: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allergies?: string[]
          created_at?: string
          foods_to_avoid?: string[]
          goal?: string | null
          no_meat_dairy_mix?: boolean
          other_rules?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          allergies?: string[]
          created_at?: string
          foods_to_avoid?: string[]
          goal?: string | null
          no_meat_dairy_mix?: boolean
          other_rules?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      food_quality_scores: {
        Row: {
          computed_at: string
          confidence_score: number
          flags: Json | null
          food_id: string
          kcal_declared: number | null
          kcal_delta_pct: number | null
          kcal_theoretical: number | null
          quality_score: number
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          confidence_score: number
          flags?: Json | null
          food_id: string
          kcal_declared?: number | null
          kcal_delta_pct?: number | null
          kcal_theoretical?: number | null
          quality_score: number
        }
        Update: {
          computed_at?: string
          confidence_score?: number
          flags?: Json | null
          food_id?: string
          kcal_declared?: number | null
          kcal_delta_pct?: number | null
          kcal_theoretical?: number | null
          quality_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "food_quality_scores_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: true
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      food_servings: {
        Row: {
          created_at: string
          food_id: string
          grams: number
          id: string
          is_default: boolean
          label: string
          quantity: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          food_id: string
          grams: number
          id?: string
          is_default?: boolean
          label: string
          quantity: number
          unit: string
        }
        Update: {
          created_at?: string
          food_id?: string
          grams?: number
          id?: string
          is_default?: boolean
          label?: string
          quantity?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_servings_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      food_synonyms: {
        Row: {
          alias: string
          alias_normalized: string
          canonical_term: string | null
          created_at: string
          food_id: string | null
          id: string
          language: string | null
        }
        ComputedFields: never
        Insert: {
          alias: string
          alias_normalized: string
          canonical_term?: string | null
          created_at?: string
          food_id?: string | null
          id?: string
          language?: string | null
        }
        Update: {
          alias?: string
          alias_normalized?: string
          canonical_term?: string | null
          created_at?: string
          food_id?: string | null
          id?: string
          language?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "food_synonyms_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          barcode: string | null
          brand: string | null
          calcium_mg: number | null
          calories: number | null
          carbs_g: number | null
          category: string | null
          copper_mg: number | null
          country: string | null
          created_at: string
          fat_g: number | null
          fiber_g: number | null
          id: string
          image_url: string | null
          iron_mg: number | null
          language: string | null
          magnesium_mg: number | null
          manganese_mg: number | null
          micros: Json | null
          name: string
          normalized_name: string
          phosphorus_mg: number | null
          potassium_mg: number | null
          protein_g: number | null
          saturated_fat_g: number | null
          search_tsv: unknown
          selenium_ug: number | null
          serving_type: string | null
          sodium_mg: number | null
          source: string
          source_id: string | null
          subcategory: string | null
          sugars_g: number | null
          updated_at: string
          user_id: string | null
          verified: boolean
          vitamin_a_ug: number | null
          vitamin_b1_mg: number | null
          vitamin_b12_ug: number | null
          vitamin_b2_mg: number | null
          vitamin_b3_mg: number | null
          vitamin_b5_mg: number | null
          vitamin_b6_mg: number | null
          vitamin_b9_ug: number | null
          vitamin_c_mg: number | null
          vitamin_d_ug: number | null
          vitamin_e_mg: number | null
          vitamin_k_ug: number | null
          water_g: number | null
          zinc_mg: number | null
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          brand?: string | null
          calcium_mg?: number | null
          calories?: number | null
          carbs_g?: number | null
          category?: string | null
          copper_mg?: number | null
          country?: string | null
          created_at?: string
          fat_g?: number | null
          fiber_g?: number | null
          id?: string
          image_url?: string | null
          iron_mg?: number | null
          language?: string | null
          magnesium_mg?: number | null
          manganese_mg?: number | null
          micros?: Json | null
          name: string
          normalized_name: string
          phosphorus_mg?: number | null
          potassium_mg?: number | null
          protein_g?: number | null
          saturated_fat_g?: number | null
          search_tsv?: never
          selenium_ug?: number | null
          serving_type?: string | null
          sodium_mg?: number | null
          source: string
          source_id?: string | null
          subcategory?: string | null
          sugars_g?: number | null
          updated_at?: string
          user_id?: string | null
          verified?: boolean
          vitamin_a_ug?: number | null
          vitamin_b1_mg?: number | null
          vitamin_b12_ug?: number | null
          vitamin_b2_mg?: number | null
          vitamin_b3_mg?: number | null
          vitamin_b5_mg?: number | null
          vitamin_b6_mg?: number | null
          vitamin_b9_ug?: number | null
          vitamin_c_mg?: number | null
          vitamin_d_ug?: number | null
          vitamin_e_mg?: number | null
          vitamin_k_ug?: number | null
          water_g?: number | null
          zinc_mg?: number | null
        }
        Update: {
          barcode?: string | null
          brand?: string | null
          calcium_mg?: number | null
          calories?: number | null
          carbs_g?: number | null
          category?: string | null
          copper_mg?: number | null
          country?: string | null
          created_at?: string
          fat_g?: number | null
          fiber_g?: number | null
          id?: string
          image_url?: string | null
          iron_mg?: number | null
          language?: string | null
          magnesium_mg?: number | null
          manganese_mg?: number | null
          micros?: Json | null
          name?: string
          normalized_name?: string
          phosphorus_mg?: number | null
          potassium_mg?: number | null
          protein_g?: number | null
          saturated_fat_g?: number | null
          search_tsv?: never
          selenium_ug?: number | null
          serving_type?: string | null
          sodium_mg?: number | null
          source?: string
          source_id?: string | null
          subcategory?: string | null
          sugars_g?: number | null
          updated_at?: string
          user_id?: string | null
          verified?: boolean
          vitamin_a_ug?: number | null
          vitamin_b1_mg?: number | null
          vitamin_b12_ug?: number | null
          vitamin_b2_mg?: number | null
          vitamin_b3_mg?: number | null
          vitamin_b5_mg?: number | null
          vitamin_b6_mg?: number | null
          vitamin_b9_ug?: number | null
          vitamin_c_mg?: number | null
          vitamin_d_ug?: number | null
          vitamin_e_mg?: number | null
          vitamin_k_ug?: number | null
          water_g?: number | null
          zinc_mg?: number | null
        }
        Relationships: []
      }
      historique_imports: {
        Row: {
          categorie: string | null
          centre: string | null
          created_at: string | null
          created_by: string | null
          diff_salaire: number | null
          diff_taux: number | null
          dossier_id: string | null
          emploi: string | null
          error_reason: string | null
          file_type: string | null
          has_error: boolean | null
          heures_m: number | null
          heures_m1: number | null
          id: string
          matricule: string
          periode: string
          periode_label: string
          salaire_m: number | null
          salaire_m1: number | null
          salarie: string
          taux_m: number | null
          taux_m1: number | null
        }
        ComputedFields: never
        Insert: {
          categorie?: string | null
          centre?: string | null
          created_at?: string | null
          created_by?: string | null
          diff_salaire?: number | null
          diff_taux?: number | null
          dossier_id?: string | null
          emploi?: string | null
          error_reason?: string | null
          file_type?: string | null
          has_error?: boolean | null
          heures_m?: number | null
          heures_m1?: number | null
          id?: string
          matricule: string
          periode: string
          periode_label: string
          salaire_m?: number | null
          salaire_m1?: number | null
          salarie: string
          taux_m?: number | null
          taux_m1?: number | null
        }
        Update: {
          categorie?: string | null
          centre?: string | null
          created_at?: string | null
          created_by?: string | null
          diff_salaire?: number | null
          diff_taux?: number | null
          dossier_id?: string | null
          emploi?: string | null
          error_reason?: string | null
          file_type?: string | null
          has_error?: boolean | null
          heures_m?: number | null
          heures_m1?: number | null
          id?: string
          matricule?: string
          periode?: string
          periode_label?: string
          salaire_m?: number | null
          salaire_m1?: number | null
          salarie?: string
          taux_m?: number | null
          taux_m1?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "historique_imports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historique_imports_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      imports: {
        Row: {
          created_at: string
          file_hash: string | null
          id: string
          nb_lignes: number
          nom_fichier: string
          periode: string | null
          type: string
          updated_at: string
          uploaded_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_hash?: string | null
          id?: string
          nb_lignes?: number
          nom_fichier: string
          periode?: string | null
          type?: string
          updated_at?: string
          uploaded_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          file_hash?: string | null
          id?: string
          nb_lignes?: number
          nom_fichier?: string
          periode?: string | null
          type?: string
          updated_at?: string
          uploaded_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "imports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      macro_goal_adjustments: {
        Row: {
          applied_carbs: number
          applied_fats: number
          applied_proteins: number
          calorie_target: number | null
          carbs_locked: boolean | null
          created_at: string
          fat_locked: boolean | null
          goal: string | null
          id: string
          mode: string
          previous_carbs: number | null
          previous_fats: number | null
          previous_proteins: number | null
          protein_locked: boolean | null
          reason: string | null
          recommended_carbs: number | null
          recommended_fats: number | null
          recommended_proteins: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          applied_carbs: number
          applied_fats: number
          applied_proteins: number
          calorie_target?: number | null
          carbs_locked?: boolean | null
          created_at?: string
          fat_locked?: boolean | null
          goal?: string | null
          id?: string
          mode: string
          previous_carbs?: number | null
          previous_fats?: number | null
          previous_proteins?: number | null
          protein_locked?: boolean | null
          reason?: string | null
          recommended_carbs?: number | null
          recommended_fats?: number | null
          recommended_proteins?: number | null
          user_id: string
        }
        Update: {
          applied_carbs?: number
          applied_fats?: number
          applied_proteins?: number
          calorie_target?: number | null
          carbs_locked?: boolean | null
          created_at?: string
          fat_locked?: boolean | null
          goal?: string | null
          id?: string
          mode?: string
          previous_carbs?: number | null
          previous_fats?: number | null
          previous_proteins?: number | null
          protein_locked?: boolean | null
          reason?: string | null
          recommended_carbs?: number | null
          recommended_fats?: number | null
          recommended_proteins?: number | null
          user_id?: string
        }
        Relationships: []
      }
      meal_plans: {
        Row: {
          created_at: string
          custom_name: string | null
          date: string
          id: string
          meal: string
          recipe_id: string | null
          servings: number
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_name?: string | null
          date: string
          id?: string
          meal: string
          recipe_id?: string | null
          servings?: number
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          custom_name?: string | null
          date?: string
          id?: string
          meal?: string
          recipe_id?: string | null
          servings?: number
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_plans_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      metabolic_profile: {
        Row: {
          activity_level: string | null
          age: number | null
          created_at: string
          sex: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_level?: string | null
          age?: number | null
          created_at?: string
          sex?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_level?: string | null
          age?: number | null
          created_at?: string
          sex?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nutrition: {
        Row: {
          base_calories: number | null
          base_carbs: number | null
          base_fats: number | null
          base_proteins: number | null
          calories: number | null
          carbs: number | null
          consumed_grams_per_unit: number | null
          consumed_quantity: number | null
          consumed_unit: string | null
          created_at: string
          date: string
          entry_source: string | null
          fats: number | null
          food_id: string | null
          id: string
          meal: string | null
          name: string
          percentage_consumed: number | null
          proteins: number | null
          recipe_id: string | null
          serving_count: number | null
          source_document_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_calories?: number | null
          base_carbs?: number | null
          base_fats?: number | null
          base_proteins?: number | null
          calories?: number | null
          carbs?: number | null
          consumed_grams_per_unit?: number | null
          consumed_quantity?: number | null
          consumed_unit?: string | null
          created_at?: string
          date: string
          entry_source?: string | null
          fats?: number | null
          food_id?: string | null
          id?: string
          meal?: string | null
          name: string
          percentage_consumed?: number | null
          proteins?: number | null
          recipe_id?: string | null
          serving_count?: number | null
          source_document_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          base_calories?: number | null
          base_carbs?: number | null
          base_fats?: number | null
          base_proteins?: number | null
          calories?: number | null
          carbs?: number | null
          consumed_grams_per_unit?: number | null
          consumed_quantity?: number | null
          consumed_unit?: string | null
          created_at?: string
          date?: string
          entry_source?: string | null
          fats?: number | null
          food_id?: string | null
          id?: string
          meal?: string | null
          name?: string
          percentage_consumed?: number | null
          proteins?: number | null
          recipe_id?: string | null
          serving_count?: number | null
          source_document_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nutrition_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_day_closures: {
        Row: {
          created_at: string
          date: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nutrition_favorites: {
        Row: {
          calories: number | null
          carbs: number | null
          created_at: string
          fats: number | null
          id: string
          meal: string | null
          name: string
          proteins: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calories?: number | null
          carbs?: number | null
          created_at?: string
          fats?: number | null
          id?: string
          meal?: string | null
          name: string
          proteins?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          calories?: number | null
          carbs?: number | null
          created_at?: string
          fats?: number | null
          id?: string
          meal?: string | null
          name?: string
          proteins?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nutrition_goals: {
        Row: {
          calorie_strategy_mode: string
          calories: number | null
          carbs: number | null
          carbs_locked: boolean
          created_at: string
          fat_locked: boolean
          fats: number | null
          goal: string | null
          last_auto_adjustment_at: string | null
          macro_strategy_mode: string
          protein_locked: boolean
          proteins: number | null
          target_rate: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calorie_strategy_mode?: string
          calories?: number | null
          carbs?: number | null
          carbs_locked?: boolean
          created_at?: string
          fat_locked?: boolean
          fats?: number | null
          goal?: string | null
          last_auto_adjustment_at?: string | null
          macro_strategy_mode?: string
          protein_locked?: boolean
          proteins?: number | null
          target_rate?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          calorie_strategy_mode?: string
          calories?: number | null
          carbs?: number | null
          carbs_locked?: boolean
          created_at?: string
          fat_locked?: boolean
          fats?: number | null
          goal?: string | null
          last_auto_adjustment_at?: string | null
          macro_strategy_mode?: string
          protein_locked?: boolean
          proteins?: number | null
          target_rate?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      outfit_feedback: {
        Row: {
          created_at: string
          id: string
          liked: boolean | null
          notes: string | null
          outfit_id: string
          rating: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          liked?: boolean | null
          notes?: string | null
          outfit_id: string
          rating?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          liked?: boolean | null
          notes?: string | null
          outfit_id?: string
          rating?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "outfit_feedback_outfit_id_fkey"
            columns: ["outfit_id"]
            isOneToOne: false
            referencedRelation: "outfits"
            referencedColumns: ["id"]
          },
        ]
      }
      outfit_items: {
        Row: {
          created_at: string
          id: string
          outfit_id: string
          position: number | null
          user_id: string
          wardrobe_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          outfit_id: string
          position?: number | null
          user_id: string
          wardrobe_item_id: string
        }
        Update: {
          created_at?: string
          id?: string
          outfit_id?: string
          position?: number | null
          user_id?: string
          wardrobe_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "outfit_items_outfit_id_fkey"
            columns: ["outfit_id"]
            isOneToOne: false
            referencedRelation: "outfits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outfit_items_wardrobe_item_id_fkey"
            columns: ["wardrobe_item_id"]
            isOneToOne: false
            referencedRelation: "wardrobe_items"
            referencedColumns: ["id"]
          },
        ]
      }
      outfits: {
        Row: {
          ai_explanation: string | null
          created_at: string
          id: string
          is_favorite: boolean
          name: string | null
          occasion: string | null
          score: number | null
          score_breakdown: NonNullable<Json>
          style: string | null
          updated_at: string
          user_id: string
          worn_at: string | null
        }
        ComputedFields: never
        Insert: {
          ai_explanation?: string | null
          created_at?: string
          id?: string
          is_favorite?: boolean
          name?: string | null
          occasion?: string | null
          score?: number | null
          score_breakdown?: NonNullable<Json>
          style?: string | null
          updated_at?: string
          user_id: string
          worn_at?: string | null
        }
        Update: {
          ai_explanation?: string | null
          created_at?: string
          id?: string
          is_favorite?: boolean
          name?: string | null
          occasion?: string | null
          score?: number | null
          score_breakdown?: NonNullable<Json>
          style?: string | null
          updated_at?: string
          user_id?: string
          worn_at?: string | null
        }
        Relationships: []
      }
      physical_goals: {
        Row: {
          completed_at: string | null
          created_at: string
          goal: string
          id: string
          started_at: string
          starting_body_fat_method: string | null
          starting_body_fat_percent: number | null
          starting_lean_mass_kg: number | null
          starting_weight_kg: number | null
          status: string
          target_body_fat_percent: number | null
          target_rate: string | null
          target_weight_kg: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          goal: string
          id?: string
          started_at: string
          starting_body_fat_method?: string | null
          starting_body_fat_percent?: number | null
          starting_lean_mass_kg?: number | null
          starting_weight_kg?: number | null
          status?: string
          target_body_fat_percent?: number | null
          target_rate?: string | null
          target_weight_kg?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          goal?: string
          id?: string
          started_at?: string
          starting_body_fat_method?: string | null
          starting_body_fat_percent?: number | null
          starting_lean_mass_kg?: number | null
          starting_weight_kg?: number | null
          status?: string
          target_body_fat_percent?: number | null
          target_rate?: string | null
          target_weight_kg?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name: string
          id: string
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      rank_promotions: {
        Row: {
          created_at: string
          id: string
          tier_index: number
          user_id: string
          xp_at_promotion: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          tier_index: number
          user_id: string
          xp_at_promotion: number
        }
        Update: {
          created_at?: string
          id?: string
          tier_index?: number
          user_id?: string
          xp_at_promotion?: number
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          action: string
          created_at: string
          id: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          user_id: string
          window_start?: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      recipe_collection_recipes: {
        Row: {
          added_at: string
          collection_id: string
          recipe_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          collection_id: string
          recipe_id: string
          user_id: string
        }
        Update: {
          added_at?: string
          collection_id?: string
          recipe_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_collection_recipes_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "recipe_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_collection_recipes_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_collections: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recipe_import_cache: {
        Row: {
          ai_summary: string | null
          analyzed_at: string
          confidence: number | null
          cook_minutes: number | null
          id: string
          ingredients: NonNullable<Json>
          notes: string | null
          per_serving_calories: number
          per_serving_carbs: number
          per_serving_fats: number
          per_serving_fiber: number
          per_serving_proteins: number
          prep_minutes: number | null
          servings: number
          source_author: string | null
          source_description: string | null
          source_image_url: string | null
          source_kind: string
          source_url: string
          tags: string[] | null
          title: string
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          analyzed_at?: string
          confidence?: number | null
          cook_minutes?: number | null
          id?: string
          ingredients?: NonNullable<Json>
          notes?: string | null
          per_serving_calories?: number
          per_serving_carbs?: number
          per_serving_fats?: number
          per_serving_fiber?: number
          per_serving_proteins?: number
          prep_minutes?: number | null
          servings?: number
          source_author?: string | null
          source_description?: string | null
          source_image_url?: string | null
          source_kind: string
          source_url: string
          tags?: string[] | null
          title: string
        }
        Update: {
          ai_summary?: string | null
          analyzed_at?: string
          confidence?: number | null
          cook_minutes?: number | null
          id?: string
          ingredients?: NonNullable<Json>
          notes?: string | null
          per_serving_calories?: number
          per_serving_carbs?: number
          per_serving_fats?: number
          per_serving_fiber?: number
          per_serving_proteins?: number
          prep_minutes?: number | null
          servings?: number
          source_author?: string | null
          source_description?: string | null
          source_image_url?: string | null
          source_kind?: string
          source_url?: string
          tags?: string[] | null
          title?: string
        }
        Relationships: []
      }
      recipe_ingredients: {
        Row: {
          category: string | null
          created_at: string
          food_id: string | null
          grams: number | null
          id: string
          item_id: string | null
          name: string
          quantity: number | null
          recipe_id: string
          sort_order: number
          unit: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          food_id?: string | null
          grams?: number | null
          id?: string
          item_id?: string | null
          name: string
          quantity?: number | null
          recipe_id: string
          sort_order?: number
          unit?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          food_id?: string | null
          grams?: number | null
          id?: string
          item_id?: string | null
          name?: string
          quantity?: number | null
          recipe_id?: string
          sort_order?: number
          unit?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recipe_ingredients_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_ingredients_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          ai_summary: string | null
          calories: number | null
          carbs_g: number | null
          category: string | null
          confidence: number | null
          cook_minutes: number | null
          created_at: string
          description: string | null
          fat_g: number | null
          fiber_g: number | null
          id: string
          image_path: string | null
          instructions: string | null
          is_favorite: boolean
          is_public: boolean
          last_reanalyzed_at: string | null
          name: string
          notes: string | null
          per_serving_calories: number | null
          per_serving_carbs: number | null
          per_serving_fats: number | null
          per_serving_fiber: number | null
          per_serving_proteins: number | null
          prep_minutes: number | null
          protein_g: number | null
          reanalysis_count: number
          saturated_fat_g: number | null
          servings: number
          source: string
          source_author: string | null
          source_description: string | null
          source_image_url: string | null
          source_kind: string | null
          source_recipe_id: string | null
          source_url: string | null
          sugars_g: number | null
          tags: string[] | null
          total_weight_g: number | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          calories?: number | null
          carbs_g?: number | null
          category?: string | null
          confidence?: number | null
          cook_minutes?: number | null
          created_at?: string
          description?: string | null
          fat_g?: number | null
          fiber_g?: number | null
          id?: string
          image_path?: string | null
          instructions?: string | null
          is_favorite?: boolean
          is_public?: boolean
          last_reanalyzed_at?: string | null
          name: string
          notes?: string | null
          per_serving_calories?: number | null
          per_serving_carbs?: number | null
          per_serving_fats?: number | null
          per_serving_fiber?: number | null
          per_serving_proteins?: number | null
          prep_minutes?: number | null
          protein_g?: number | null
          reanalysis_count?: number
          saturated_fat_g?: number | null
          servings?: number
          source?: string
          source_author?: string | null
          source_description?: string | null
          source_image_url?: string | null
          source_kind?: string | null
          source_recipe_id?: string | null
          source_url?: string | null
          sugars_g?: number | null
          tags?: string[] | null
          total_weight_g?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          ai_summary?: string | null
          calories?: number | null
          carbs_g?: number | null
          category?: string | null
          confidence?: number | null
          cook_minutes?: number | null
          created_at?: string
          description?: string | null
          fat_g?: number | null
          fiber_g?: number | null
          id?: string
          image_path?: string | null
          instructions?: string | null
          is_favorite?: boolean
          is_public?: boolean
          last_reanalyzed_at?: string | null
          name?: string
          notes?: string | null
          per_serving_calories?: number | null
          per_serving_carbs?: number | null
          per_serving_fats?: number | null
          per_serving_fiber?: number | null
          per_serving_proteins?: number | null
          prep_minutes?: number | null
          protein_g?: number | null
          reanalysis_count?: number
          saturated_fat_g?: number | null
          servings?: number
          source?: string
          source_author?: string | null
          source_description?: string | null
          source_image_url?: string | null
          source_kind?: string | null
          source_recipe_id?: string | null
          source_url?: string | null
          sugars_g?: number | null
          tags?: string[] | null
          total_weight_g?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recipes_source_recipe_id_fkey"
            columns: ["source_recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      regles_analyse: {
        Row: {
          categorie: string
          created_at: string
          id: string
          regles: NonNullable<Json>
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          categorie: string
          created_at?: string
          id?: string
          regles?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          categorie?: string
          created_at?: string
          id?: string
          regles?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      reward_catalog: {
        Row: {
          active: boolean
          category: string
          description: string | null
          diminishing_curve: number[] | null
          diminishing_group: string | null
          source_key: string
          updated_at: string
          weekly_cap: number | null
          xp_amount: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category: string
          description?: string | null
          diminishing_curve?: number[] | null
          diminishing_group?: string | null
          source_key: string
          updated_at?: string
          weekly_cap?: number | null
          xp_amount: number
        }
        Update: {
          active?: boolean
          category?: string
          description?: string | null
          diminishing_curve?: number[] | null
          diminishing_group?: string | null
          source_key?: string
          updated_at?: string
          weekly_cap?: number | null
          xp_amount?: number
        }
        Relationships: []
      }
      saved_meal_items: {
        Row: {
          base_calories: number | null
          base_carbs: number | null
          base_fats: number | null
          base_proteins: number | null
          calories: number | null
          carbs: number | null
          consumed_grams_per_unit: number | null
          consumed_quantity: number | null
          consumed_unit: string | null
          created_at: string
          fats: number | null
          food_id: string | null
          id: string
          name: string
          proteins: number | null
          saved_meal_id: string
          serving_count: number | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          base_calories?: number | null
          base_carbs?: number | null
          base_fats?: number | null
          base_proteins?: number | null
          calories?: number | null
          carbs?: number | null
          consumed_grams_per_unit?: number | null
          consumed_quantity?: number | null
          consumed_unit?: string | null
          created_at?: string
          fats?: number | null
          food_id?: string | null
          id?: string
          name: string
          proteins?: number | null
          saved_meal_id: string
          serving_count?: number | null
          sort_order?: number
        }
        Update: {
          base_calories?: number | null
          base_carbs?: number | null
          base_fats?: number | null
          base_proteins?: number | null
          calories?: number | null
          carbs?: number | null
          consumed_grams_per_unit?: number | null
          consumed_quantity?: number | null
          consumed_unit?: string | null
          created_at?: string
          fats?: number | null
          food_id?: string | null
          id?: string
          name?: string
          proteins?: number | null
          saved_meal_id?: string
          serving_count?: number | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "saved_meal_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_meal_items_saved_meal_id_fkey"
            columns: ["saved_meal_id"]
            isOneToOne: false
            referencedRelation: "saved_meals"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_meals: {
        Row: {
          created_at: string
          id: string
          meal: string | null
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          meal?: string | null
          name: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          meal?: string | null
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      shopping_list: {
        Row: {
          added_at: string
          category: string | null
          created_at: string
          done: boolean
          id: string
          item_id: string | null
          name: string
          quantity: number | null
          unit: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          category?: string | null
          created_at?: string
          done?: boolean
          id?: string
          item_id?: string | null
          name: string
          quantity?: number | null
          unit?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          added_at?: string
          category?: string | null
          created_at?: string
          done?: boolean
          id?: string
          item_id?: string | null
          name?: string
          quantity?: number | null
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      silae_sync_logs: {
        Row: {
          completed_at: string | null
          error_message: string | null
          id: string
          records_synced: number
          started_at: string
          status: string
          sync_type: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          error_message?: string | null
          id?: string
          records_synced?: number
          started_at?: string
          status?: string
          sync_type: string
        }
        Update: {
          completed_at?: string | null
          error_message?: string | null
          id?: string
          records_synced?: number
          started_at?: string
          status?: string
          sync_type?: string
        }
        Relationships: []
      }
      stc: {
        Row: {
          created_at: string
          date_sortie: string
          dossier_id: string
          id: string
          montant: number | null
          motif: string
          salarie_nom: string
          statut: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_sortie: string
          dossier_id: string
          id?: string
          montant?: number | null
          motif: string
          salarie_nom: string
          statut?: string
        }
        Update: {
          created_at?: string
          date_sortie?: string
          dossier_id?: string
          id?: string
          montant?: number | null
          motif?: string
          salarie_nom?: string
          statut?: string
        }
        Relationships: [
          {
            foreignKeyName: "stc_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_history: {
        Row: {
          action_type: string
          created_at: string
          id: string
          item_id: string | null
          item_name: string
          meal_name: string | null
          quantity_after: number | null
          quantity_before: number | null
          room_id: string | null
          source: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          item_id?: string | null
          item_name: string
          meal_name?: string | null
          quantity_after?: number | null
          quantity_before?: number | null
          room_id?: string | null
          source?: string | null
          user_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          item_id?: string | null
          item_name?: string
          meal_name?: string | null
          quantity_after?: number | null
          quantity_before?: number | null
          room_id?: string | null
          source?: string | null
          user_id?: string
        }
        Relationships: []
      }
      supplement_logs: {
        Row: {
          created_at: string
          date: string
          id: string
          source_document_id: string | null
          supplement_id: string
          taken: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          source_document_id?: string | null
          supplement_id: string
          taken?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          source_document_id?: string | null
          supplement_id?: string
          taken?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplement_logs_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplement_logs_supplement_id_fkey"
            columns: ["supplement_id"]
            isOneToOne: false
            referencedRelation: "supplements"
            referencedColumns: ["id"]
          },
        ]
      }
      supplements: {
        Row: {
          created_at: string
          dosage: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          sort_order: number
          source_document_id: string | null
          unit: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dosage?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          sort_order?: number
          source_document_id?: string | null
          unit?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dosage?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          sort_order?: number
          source_document_id?: string | null
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplements_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      taches: {
        Row: {
          assignee_id: string | null
          categorie: string
          created_at: string
          description: string | null
          dossier_id: string | null
          echeance: string | null
          id: string
          priorite: string
          statut: string
          titre: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          categorie?: string
          created_at?: string
          description?: string | null
          dossier_id?: string | null
          echeance?: string | null
          id?: string
          priorite?: string
          statut?: string
          titre: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          categorie?: string
          created_at?: string
          description?: string | null
          dossier_id?: string | null
          echeance?: string | null
          id?: string
          priorite?: string
          statut?: string
          titre?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "taches_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taches_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      taches_recurrentes: {
        Row: {
          active: boolean
          assignee_id: string | null
          categorie: string
          created_at: string | null
          date_debut: string
          date_fin: string | null
          derniere_generation: string | null
          description: string | null
          dossier_id: string | null
          frequence: string
          id: string
          jour_de_semaine: number | null
          jour_du_mois: number | null
          mois_de_annee: number | null
          priorite: string
          titre: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          assignee_id?: string | null
          categorie?: string
          created_at?: string | null
          date_debut?: string
          date_fin?: string | null
          derniere_generation?: string | null
          description?: string | null
          dossier_id?: string | null
          frequence: string
          id?: string
          jour_de_semaine?: number | null
          jour_du_mois?: number | null
          mois_de_annee?: number | null
          priorite?: string
          titre: string
        }
        Update: {
          active?: boolean
          assignee_id?: string | null
          categorie?: string
          created_at?: string | null
          date_debut?: string
          date_fin?: string | null
          derniere_generation?: string | null
          description?: string | null
          dossier_id?: string | null
          frequence?: string
          id?: string
          jour_de_semaine?: number | null
          jour_du_mois?: number | null
          mois_de_annee?: number | null
          priorite?: string
          titre?: string
        }
        Relationships: [
          {
            foreignKeyName: "taches_recurrentes_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_activity: {
        Row: {
          created_at: string
          id: string
          label: string
          metadata: NonNullable<Json>
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          metadata?: NonNullable<Json>
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          metadata?: NonNullable<Json>
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      user_exercise_illustrations: {
        Row: {
          created_at: string
          exercise_name: string
          exercise_reference_id: string | null
          id: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_name: string
          exercise_reference_id?: string | null
          id?: string
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          exercise_name?: string
          exercise_reference_id?: string | null
          id?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_exercise_illustrations_exercise_reference_id_fkey"
            columns: ["exercise_reference_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
        ]
      }
      user_exercise_reference: {
        Row: {
          category: string | null
          created_at: string
          discipline_id: string
          id: string
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          discipline_id?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string | null
          created_at?: string
          discipline_id?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_pdfs: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size: number
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          ai_preferences: NonNullable<Json>
          animations_enabled: boolean
          created_at: string
          height_cm: number | null
          id: string
          notifications_enabled: boolean
          theme: string
          units: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_preferences?: NonNullable<Json>
          animations_enabled?: boolean
          created_at?: string
          height_cm?: number | null
          id?: string
          notifications_enabled?: boolean
          theme?: string
          units?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_preferences?: NonNullable<Json>
          animations_enabled?: boolean
          created_at?: string
          height_cm?: number | null
          id?: string
          notifications_enabled?: boolean
          theme?: string
          units?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_stats: {
        Row: {
          created_at: string
          level: number
          total_actions: number
          updated_at: string
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          level?: number
          total_actions?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          created_at?: string
          level?: number
          total_actions?: number
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
      users_profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
        }
        Relationships: []
      }
      wardrobe_items: {
        Row: {
          ai_description: string | null
          ai_metadata: NonNullable<Json>
          brand: string | null
          category: string
          created_at: string
          fit: string | null
          formality: string | null
          id: string
          is_active: boolean
          material: string | null
          name: string | null
          pattern: string | null
          primary_color: string | null
          processed_storage_path: string | null
          seasons: string[]
          secondary_colors: string[]
          size: string | null
          sleeve_length: string | null
          storage_path: string
          subcategory: string | null
          updated_at: string
          usage: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_description?: string | null
          ai_metadata?: NonNullable<Json>
          brand?: string | null
          category: string
          created_at?: string
          fit?: string | null
          formality?: string | null
          id?: string
          is_active?: boolean
          material?: string | null
          name?: string | null
          pattern?: string | null
          primary_color?: string | null
          processed_storage_path?: string | null
          seasons?: string[]
          secondary_colors?: string[]
          size?: string | null
          sleeve_length?: string | null
          storage_path: string
          subcategory?: string | null
          updated_at?: string
          usage?: string[]
          user_id: string
        }
        Update: {
          ai_description?: string | null
          ai_metadata?: NonNullable<Json>
          brand?: string | null
          category?: string
          created_at?: string
          fit?: string | null
          formality?: string | null
          id?: string
          is_active?: boolean
          material?: string | null
          name?: string | null
          pattern?: string | null
          primary_color?: string | null
          processed_storage_path?: string | null
          seasons?: string[]
          secondary_colors?: string[]
          size?: string | null
          sleeve_length?: string | null
          storage_path?: string
          subcategory?: string | null
          updated_at?: string
          usage?: string[]
          user_id?: string
        }
        Relationships: []
      }
      wardrobe_preferences: {
        Row: {
          avoided_colors: string[]
          avoided_styles: string[]
          created_at: string
          preferences: NonNullable<Json>
          preferred_colors: string[]
          preferred_styles: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avoided_colors?: string[]
          avoided_styles?: string[]
          created_at?: string
          preferences?: NonNullable<Json>
          preferred_colors?: string[]
          preferred_styles?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          avoided_colors?: string[]
          avoided_styles?: string[]
          created_at?: string
          preferences?: NonNullable<Json>
          preferred_colors?: string[]
          preferred_styles?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      weekly_plan_days: {
        Row: {
          created_at: string
          day_of_week: number
          id: string
          kind: string
          muscle_groups: string[]
          template_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_of_week: number
          id?: string
          kind: string
          muscle_groups?: string[]
          template_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          day_of_week?: number
          id?: string
          kind?: string
          muscle_groups?: string[]
          template_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_plan_days_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_reports: {
        Row: {
          ai_analysis: NonNullable<Json>
          body_data: NonNullable<Json>
          created_at: string | null
          fitness_data: NonNullable<Json>
          id: string
          nutrition_data: NonNullable<Json>
          pdf_url: string | null
          status: string | null
          summary: NonNullable<Json>
          user_id: string
          week_end: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          ai_analysis?: NonNullable<Json>
          body_data?: NonNullable<Json>
          created_at?: string | null
          fitness_data?: NonNullable<Json>
          id?: string
          nutrition_data?: NonNullable<Json>
          pdf_url?: string | null
          status?: string | null
          summary?: NonNullable<Json>
          user_id: string
          week_end: string
          week_start: string
        }
        Update: {
          ai_analysis?: NonNullable<Json>
          body_data?: NonNullable<Json>
          created_at?: string | null
          fitness_data?: NonNullable<Json>
          id?: string
          nutrition_data?: NonNullable<Json>
          pdf_url?: string | null
          status?: string | null
          summary?: NonNullable<Json>
          user_id?: string
          week_end?: string
          week_start?: string
        }
        Relationships: []
      }
      workout_analyses: {
        Row: {
          created_at: string
          id: string
          summary: NonNullable<Json>
          updated_at: string
          user_id: string
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          summary: NonNullable<Json>
          updated_at?: string
          user_id: string
          workout_id: string
        }
        Update: {
          created_at?: string
          id?: string
          summary?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_analyses_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: true
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_segments: {
        Row: {
          completed: boolean
          created_at: string
          discipline: string | null
          exercise_id: string | null
          id: string
          label: string
          metric_key: string | null
          metrics: NonNullable<Json>
          position: number
          updated_at: string
          user_id: string
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          discipline?: string | null
          exercise_id?: string | null
          id?: string
          label: string
          metric_key?: string | null
          metrics?: NonNullable<Json>
          position?: number
          updated_at?: string
          user_id: string
          workout_id: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          discipline?: string | null
          exercise_id?: string | null
          id?: string
          label?: string
          metric_key?: string | null
          metrics?: NonNullable<Json>
          position?: number
          updated_at?: string
          user_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_segments_discipline_fkey"
            columns: ["discipline"]
            isOneToOne: false
            referencedRelation: "disciplines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_segments_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_segments_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_template_exercises: {
        Row: {
          created_at: string
          default_duration_seconds: number | null
          default_reps: number | null
          default_sets: number | null
          default_weight: number | null
          exercise_reference_id: string | null
          id: string
          name: string
          notes: string | null
          position: number
          superset_group: number | null
          template_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_duration_seconds?: number | null
          default_reps?: number | null
          default_sets?: number | null
          default_weight?: number | null
          exercise_reference_id?: string | null
          id?: string
          name: string
          notes?: string | null
          position?: number
          superset_group?: number | null
          template_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          default_duration_seconds?: number | null
          default_reps?: number | null
          default_sets?: number | null
          default_weight?: number | null
          exercise_reference_id?: string | null
          id?: string
          name?: string
          notes?: string | null
          position?: number
          superset_group?: number | null
          template_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_template_exercises_exercise_reference_id_fkey"
            columns: ["exercise_reference_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_template_exercises_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_template_segments: {
        Row: {
          created_at: string
          discipline: string | null
          exercise_reference_id: string | null
          id: string
          label: string
          metric_key: string | null
          metrics: NonNullable<Json>
          position: number
          template_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discipline?: string | null
          exercise_reference_id?: string | null
          id?: string
          label: string
          metric_key?: string | null
          metrics?: NonNullable<Json>
          position?: number
          template_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          discipline?: string | null
          exercise_reference_id?: string | null
          id?: string
          label?: string
          metric_key?: string | null
          metrics?: NonNullable<Json>
          position?: number
          template_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_template_segments_discipline_fkey"
            columns: ["discipline"]
            isOneToOne: false
            referencedRelation: "disciplines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_template_segments_exercise_reference_id_fkey"
            columns: ["exercise_reference_id"]
            isOneToOne: false
            referencedRelation: "exercise_reference"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_template_segments_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_templates: {
        Row: {
          color: string
          course_key: string | null
          created_at: string
          icon: string
          id: string
          name: string
          source_document_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          course_key?: string | null
          created_at?: string
          icon?: string
          id?: string
          name: string
          source_document_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          course_key?: string | null
          created_at?: string
          icon?: string
          id?: string
          name?: string
          source_document_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_templates_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      workouts: {
        Row: {
          created_at: string
          date: string
          discipline: string
          duration_minutes: number | null
          gym_location: string
          id: string
          level_after: number | null
          level_before: number | null
          metadata: NonNullable<Json>
          name: string
          notes: string | null
          status: string
          updated_at: string
          user_id: string
          xp_after: number | null
          xp_before: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          discipline?: string
          duration_minutes?: number | null
          gym_location?: string
          id?: string
          level_after?: number | null
          level_before?: number | null
          metadata?: NonNullable<Json>
          name: string
          notes?: string | null
          status?: string
          updated_at?: string
          user_id: string
          xp_after?: number | null
          xp_before?: number | null
        }
        Update: {
          created_at?: string
          date?: string
          discipline?: string
          duration_minutes?: number | null
          gym_location?: string
          id?: string
          level_after?: number | null
          level_before?: number | null
          metadata?: NonNullable<Json>
          name?: string
          notes?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          xp_after?: number | null
          xp_before?: number | null
        }
        Relationships: []
      }
      xp_events: {
        Row: {
          amount: number
          created_at: string
          dedup_key: string | null
          id: string
          source: string
          user_id: string
          workout_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          dedup_key?: string | null
          id?: string
          source: string
          user_id: string
          workout_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          dedup_key?: string | null
          id?: string
          source?: string
          user_id?: string
          workout_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "xp_events_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_briefing_matinal: {
        Row: {
          arrets_actifs: number | null
          dossiers_actifs: number | null
          dsn_48h: number | null
          dsn_aujourdhui: number | null
          stc_en_cours: number | null
          taches_urgentes: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      apply_calorie_goal_adjustment: {
        Args: {
          _applied_calories: number
          _applied_carbs?: number
          _applied_fats?: number
          _applied_proteins?: number
          _carbs_locked?: boolean
          _fat_locked?: boolean
          _goal?: string
          _macro_mode?: string
          _macro_reason?: string
          _mode: string
          _protein_locked?: boolean
          _reason?: string
          _recommended_calories?: number
          _recommended_carbs?: number
          _recommended_fats?: number
          _recommended_proteins?: number
          _reference_source?: string
          _reference_tdee_kcal?: number
          _target_rate?: string
        }
        Returns: undefined
      }
      apply_macro_goal_adjustment: {
        Args: {
          _applied_carbs: number
          _applied_fats: number
          _applied_proteins: number
          _calorie_target?: number
          _carbs_locked?: boolean
          _fat_locked?: boolean
          _goal?: string
          _mode: string
          _protein_locked?: boolean
          _reason?: string
          _recommended_carbs?: number
          _recommended_fats?: number
          _recommended_proteins?: number
        }
        Returns: undefined
      }
      archive_exercise_reference: { Args: { p_id: string }; Returns: undefined }
      award_character_xp: {
        Args: {
          _amount: number
          _dedup_key?: string
          _source: string
          _user_id: string
          _workout_id?: string
        }
        Returns: undefined
      }
      award_diminishing_reward: {
        Args: {
          _dedup_key: string
          _occurrence_index: number
          _source_key: string
          _user_id: string
        }
        Returns: undefined
      }
      award_reward_event: {
        Args: { _dedup_key?: string; _source_key: string; _workout_id?: string }
        Returns: undefined
      }
      cleanup_expired_cache: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_old_pdfs: { Args: Record<PropertyKey, never>; Returns: undefined }
      compute_achievement_stats: { Args: { _uid: string }; Returns: Json }
      compute_fitness_stats: { Args: { _uid: string }; Returns: Json }
      compute_level_from_xp: { Args: { _xp: number }; Returns: number }
      compute_tier_index_from_xp: { Args: { _xp: number }; Returns: number }
      create_custom_food_with_barcode: {
        Args: {
          p_barcode: string
          p_brand?: string
          p_calories?: number
          p_carbs_g?: number
          p_category?: string
          p_fat_g?: number
          p_name: string
          p_protein_g?: number
          p_serving_grams?: number
          p_serving_unit?: string
        }
        Returns: {
          barcode: string | null
          brand: string | null
          calcium_mg: number | null
          calories: number | null
          carbs_g: number | null
          category: string | null
          copper_mg: number | null
          country: string | null
          created_at: string
          fat_g: number | null
          fiber_g: number | null
          id: string
          image_url: string | null
          iron_mg: number | null
          language: string | null
          magnesium_mg: number | null
          manganese_mg: number | null
          micros: Json | null
          name: string
          normalized_name: string
          phosphorus_mg: number | null
          potassium_mg: number | null
          protein_g: number | null
          saturated_fat_g: number | null
          search_tsv: unknown
          selenium_ug: number | null
          serving_type: string | null
          sodium_mg: number | null
          source: string
          source_id: string | null
          subcategory: string | null
          sugars_g: number | null
          updated_at: string
          user_id: string | null
          verified: boolean
          vitamin_a_ug: number | null
          vitamin_b1_mg: number | null
          vitamin_b12_ug: number | null
          vitamin_b2_mg: number | null
          vitamin_b3_mg: number | null
          vitamin_b5_mg: number | null
          vitamin_b6_mg: number | null
          vitamin_b9_ug: number | null
          vitamin_c_mg: number | null
          vitamin_d_ug: number | null
          vitamin_e_mg: number | null
          vitamin_k_ug: number | null
          water_g: number | null
          zinc_mg: number | null
        }
        SetofOptions: {
          from: "*"
          to: "foods"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_saved_meal: {
        Args: { p_items?: Json; p_meal?: string; p_name: string }
        Returns: string
      }
      delete_exercise_reference_if_unused: {
        Args: { p_id: string }
        Returns: boolean
      }
      deposit_document_analysis: {
        Args: { p_document_id: string; p_modules: Json }
        Returns: Json
      }
      duplicate_saved_meal: { Args: { p_id: string }; Returns: string }
      f_unaccent: { Args: { "": string }; Returns: string }
      frequent_foods: {
        Args: { p_days?: number; p_limit?: number }
        Returns: {
          calories: number
          carbs: number
          cnt: number
          fats: number
          name: string
          proteins: number
        }[]
      }
      generer_taches_recurrentes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_user_streak_days: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      is_paie_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      log_saved_meal: {
        Args: { p_date?: string; p_meal?: string; p_meal_id: string }
        Returns: number
      }
      merge_exercise_references: {
        Args: { p_archive_id: string; p_keep_id: string }
        Returns: string
      }
      recompute_recipe_nutrition: {
        Args: { p_recipe: string }
        Returns: undefined
      }
      record_cortex_ascension: {
        Args: { _tier_index: number; _user_id: string }
        Returns: undefined
      }
      restore_exercise_reference: { Args: { p_id: string }; Returns: undefined }
      restore_exercise_reference_import: {
        Args: { p_run_id: string }
        Returns: {
          deleted_count: number
          restored_count: number
        }[]
      }
      revoke_character_xp_for_workout: {
        Args: { _workout_id: string }
        Returns: undefined
      }
      run_weekly_backups: { Args: Record<PropertyKey, never>; Returns: number }
      undo_exercise_merge: {
        Args: { p_merge_log_id: string }
        Returns: undefined
      }
      update_saved_meal: {
        Args: { p_id: string; p_items?: Json; p_meal?: string; p_name: string }
        Returns: undefined
      }
    }
    Enums: {
      reminder_priority: "low" | "medium" | "high" | "urgent"
      reminder_recurrence: "none" | "daily" | "weekly" | "monthly" | "yearly"
      reminder_status: "todo" | "in_progress" | "done"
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
    Enums: {
      reminder_priority: ["low", "medium", "high", "urgent"],
      reminder_recurrence: ["none", "daily", "weekly", "monthly", "yearly"],
      reminder_status: ["todo", "in_progress", "done"],
    },
  },
} as const
