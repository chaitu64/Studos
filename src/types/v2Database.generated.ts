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
    PostgrestVersion: "14.18"
  }
  studos_v2: {
    Tables: {
      achievement_details: {
        Row: {
          achieved_date: string | null
          achievement_type: string
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          credential_id: string | null
          credential_url: string | null
          issuing_organization: string | null
        }
        ComputedFields: never
        Insert: {
          achieved_date?: string | null
          achievement_type?: string
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          credential_id?: string | null
          credential_url?: string | null
          issuing_organization?: string | null
        }
        Update: {
          achieved_date?: string | null
          achievement_type?: string
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          credential_id?: string | null
          credential_url?: string | null
          issuing_organization?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "achievement_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "achievement_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "achievement_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      app_change_requests: {
        Row: {
          category: string
          component_name: string | null
          created_at: string
          current_behavior: string | null
          description: string | null
          id: string
          priority: string
          requested_change: string
          screen: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          component_name?: string | null
          created_at?: string
          current_behavior?: string | null
          description?: string | null
          id?: string
          priority?: string
          requested_change: string
          screen?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          component_name?: string | null
          created_at?: string
          current_behavior?: string | null
          description?: string | null
          id?: string
          priority?: string
          requested_change?: string
          screen?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_issue_reports: {
        Row: {
          actual_behavior: string | null
          category: string
          component_name: string | null
          created_at: string
          description: string
          expected_behavior: string | null
          id: string
          priority: string
          screen: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actual_behavior?: string | null
          category: string
          component_name?: string | null
          created_at?: string
          description: string
          expected_behavior?: string | null
          id?: string
          priority?: string
          screen?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_behavior?: string | null
          category?: string
          component_name?: string | null
          created_at?: string
          description?: string
          expected_behavior?: string | null
          id?: string
          priority?: string
          screen?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      attachments: {
        Row: {
          content_id: string
          created_at: string
          external_url: string | null
          file_name: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          position: number
          storage_bucket: string | null
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          content_id: string
          created_at?: string
          external_url?: string | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          position?: number
          storage_bucket?: string | null
          storage_path?: string | null
        }
        Update: {
          content_id?: string
          created_at?: string
          external_url?: string | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          position?: number
          storage_bucket?: string | null
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmark_collection_contents: {
        Row: {
          added_at: string
          collection_id: string
          content_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          collection_id: string
          content_id: string
          user_id?: string
        }
        Update: {
          added_at?: string
          collection_id?: string
          content_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmark_collection_contents_collection_id_user_id_fkey"
            columns: ["collection_id", "user_id"]
            isOneToOne: false
            referencedRelation: "bookmark_collections"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "bookmark_collection_contents_user_id_content_id_fkey"
            columns: ["user_id", "content_id"]
            isOneToOne: false
            referencedRelation: "bookmarks"
            referencedColumns: ["user_id", "content_id"]
          },
        ]
      }
      bookmark_collection_tools: {
        Row: {
          added_at: string
          collection_id: string
          tool_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          collection_id: string
          tool_id: string
          user_id?: string
        }
        Update: {
          added_at?: string
          collection_id?: string
          tool_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmark_collection_tools_collection_id_user_id_fkey"
            columns: ["collection_id", "user_id"]
            isOneToOne: false
            referencedRelation: "bookmark_collections"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "bookmark_collection_tools_user_id_tool_id_fkey"
            columns: ["user_id", "tool_id"]
            isOneToOne: false
            referencedRelation: "tool_bookmarks"
            referencedColumns: ["user_id", "tool_id"]
          },
        ]
      }
      bookmark_collections: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      bookmarks: {
        Row: {
          content_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          content_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          id: string
          name: string
          parent_id: string | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          parent_id?: string | null
          slug: string
        }
        Update: {
          id?: string
          name?: string
          parent_id?: string | null
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rooms: {
        Row: {
          created_at: string
          description: string
          id: string
          slug: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          slug: string
          title: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          slug?: string
          title?: string
        }
        Relationships: []
      }
      collaboration_requests: {
        Row: {
          applicant_evidence_url: string | null
          applicant_id: string
          availability_confirmed: boolean
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at: string
          id: string
          message: string | null
          requested_role: string | null
          responded_at: string | null
          reviewed_by: string | null
          status: Database["studos_v2"]["Enums"]["request_state"]
          terms_acknowledged: boolean
        }
        ComputedFields: never
        Insert: {
          applicant_evidence_url?: string | null
          applicant_id: string
          availability_confirmed?: boolean
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          id?: string
          message?: string | null
          requested_role?: string | null
          responded_at?: string | null
          reviewed_by?: string | null
          status?: Database["studos_v2"]["Enums"]["request_state"]
          terms_acknowledged?: boolean
        }
        Update: {
          applicant_evidence_url?: string | null
          applicant_id?: string
          availability_confirmed?: boolean
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          id?: string
          message?: string | null
          requested_role?: string | null
          responded_at?: string | null
          reviewed_by?: string | null
          status?: Database["studos_v2"]["Enums"]["request_state"]
          terms_acknowledged?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "collaboration_requests_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "collaboration_requests_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "collaboration_requests_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      comment_reactions: {
        Row: {
          comment_id: string
          created_at: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          reaction_type?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_reactions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string
          body: string
          content_id: string
          created_at: string
          id: string
          parent_comment_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          content_id: string
          created_at?: string
          id?: string
          parent_comment_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          content_id?: string
          created_at?: string
          id?: string
          parent_comment_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_comment_id_content_id_fkey"
            columns: ["parent_comment_id", "content_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id", "content_id"]
          },
        ]
      }
      connect_availability: {
        Row: {
          collaboration_types: string[]
          created_at: string
          domains: string[]
          introduction: string
          is_available: boolean
          skills: string[]
          updated_at: string
          user_id: string
          visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        ComputedFields: never
        Insert: {
          collaboration_types?: string[]
          created_at?: string
          domains?: string[]
          introduction?: string
          is_available?: boolean
          skills?: string[]
          updated_at?: string
          user_id: string
          visibility?: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Update: {
          collaboration_types?: string[]
          created_at?: string
          domains?: string[]
          introduction?: string
          is_available?: boolean
          skills?: string[]
          updated_at?: string
          user_id?: string
          visibility?: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Relationships: []
      }
      connect_invitations: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          responded_at?: string | null
          sender_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          responded_at?: string | null
          sender_id?: string
          status?: string
        }
        Relationships: []
      }
      connect_recruitment_details: {
        Row: {
          content_id: string
          domain: string
          request_key: string
          roles_required: string[]
          stage: string
          tagline: string
          team_type: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          domain: string
          request_key: string
          roles_required: string[]
          stage: string
          tagline: string
          team_type: string
        }
        Update: {
          content_id?: string
          domain?: string
          request_key?: string
          roles_required?: string[]
          stage?: string
          tagline?: string
          team_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "connect_recruitment_details_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: true
            referencedRelation: "team_opening_details"
            referencedColumns: ["content_id"]
          },
        ]
      }
      content_collaborators: {
        Row: {
          content_id: string
          joined_at: string
          role: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          joined_at?: string
          role?: string | null
          user_id: string
        }
        Update: {
          content_id?: string
          joined_at?: string
          role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_collaborators_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_collaborators_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_collaborators_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      content_links: {
        Row: {
          content_id: string
          id: string
          label: string | null
          link_type: string
          position: number
          url: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          id?: string
          label?: string | null
          link_type: string
          position?: number
          url: string
        }
        Update: {
          content_id?: string
          id?: string
          label?: string | null
          link_type?: string
          position?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_links_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_links_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_links_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      content_owner_lifecycle: {
        Row: {
          action: string
          changed_at: string
          content_id: string
          previous_status: Database["studos_v2"]["Enums"]["publication_state"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at: string
          content_id: string
          previous_status: Database["studos_v2"]["Enums"]["publication_state"]
          user_id: string
        }
        Update: {
          action?: string
          changed_at?: string
          content_id?: string
          previous_status?: Database["studos_v2"]["Enums"]["publication_state"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_owner_lifecycle_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: true
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_owner_lifecycle_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: true
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_owner_lifecycle_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: true
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      content_skills: {
        Row: {
          content_id: string
          relationship_type: string
          skill_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          relationship_type: string
          skill_id: string
        }
        Update: {
          content_id?: string
          relationship_type?: string
          skill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_skills_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_skills_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_skills_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      content_tags: {
        Row: {
          content_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          tag_id: string
        }
        Update: {
          content_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_tags_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_tags_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_tags_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      content_view_history: {
        Row: {
          content_id: string
          last_viewed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          last_viewed_at?: string
          user_id?: string
        }
        Update: {
          content_id?: string
          last_viewed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_view_history_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_view_history_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_view_history_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      contents: {
        Row: {
          author_id: string
          category_id: string | null
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at: string
          deleted_at: string | null
          description: string
          id: string
          institution_id: string | null
          published_at: string | null
          status: Database["studos_v2"]["Enums"]["publication_state"]
          title: string
          updated_at: string
          visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category_id?: string | null
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          deleted_at?: string | null
          description?: string
          id?: string
          institution_id?: string | null
          published_at?: string | null
          status?: Database["studos_v2"]["Enums"]["publication_state"]
          title: string
          updated_at?: string
          visibility?: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Update: {
          author_id?: string
          category_id?: string | null
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          deleted_at?: string | null
          description?: string
          id?: string
          institution_id?: string | null
          published_at?: string | null
          status?: Database["studos_v2"]["Enums"]["publication_state"]
          title?: string
          updated_at?: string
          visibility?: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Relationships: [
          {
            foreignKeyName: "contents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contents_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          last_read_message_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          last_read_message_id?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          last_read_message_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      conversation_requests: {
        Row: {
          conversation_id: string | null
          created_at: string
          id: string
          introductory_message: string | null
          recipient_id: string
          requester_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          created_at?: string
          id?: string
          introductory_message?: string | null
          recipient_id: string
          requester_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          id?: string
          introductory_message?: string | null
          recipient_id?: string
          requester_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: []
      }
      conversations: {
        Row: {
          conversation_type: string | null
          created_at: string
          created_by: string
          direct_member_high: string | null
          direct_member_low: string | null
          id: string
          kind: string
          last_message_at: string | null
          last_message_preview: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_type?: string | null
          created_at?: string
          created_by: string
          direct_member_high?: string | null
          direct_member_low?: string | null
          id?: string
          kind?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          title?: string | null
        }
        Update: {
          conversation_type?: string | null
          created_at?: string
          created_by?: string
          direct_member_high?: string | null
          direct_member_low?: string | null
          id?: string
          kind?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          title?: string | null
        }
        Relationships: []
      }
      follow_requests: {
        Row: { created_at: string; recipient_id: string; requester_id: string; status: string; updated_at: string }
        ComputedFields: never
        Insert: { created_at?: string; recipient_id: string; requester_id: string; status?: string; updated_at?: string }
        Update: { created_at?: string; recipient_id?: string; requester_id?: string; status?: string; updated_at?: string }
        Relationships: []
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: []
      }
      github_portfolio_cache: {
        Row: {
          analytics: NonNullable<Json>
          fetched_at: string
          github_account_id: number
          github_username: string
          published: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analytics: NonNullable<Json>
          fetched_at?: string
          github_account_id: number
          github_username: string
          published?: boolean
          user_id: string
        }
        Update: {
          analytics?: NonNullable<Json>
          fetched_at?: string
          github_account_id?: number
          github_username?: string
          published?: boolean
          user_id?: string
        }
        Relationships: []
      }
      help_request_details: {
        Row: {
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          deadline: string | null
          help_type: string
          related_content_id: string | null
          resolution_status: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          deadline?: string | null
          help_type?: string
          related_content_id?: string | null
          resolution_status?: string
          urgency?: string
        }
        Update: {
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          deadline?: string | null
          help_type?: string
          related_content_id?: string | null
          resolution_status?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_request_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "help_request_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "help_request_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "help_request_details_related_content_id_fkey"
            columns: ["related_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "help_request_details_related_content_id_fkey"
            columns: ["related_content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "help_request_details_related_content_id_fkey"
            columns: ["related_content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      hidden_contents: {
        Row: {
          content_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          created_at?: string
          user_id?: string
        }
        Update: {
          content_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_contents_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_contents_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_contents_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_details: {
        Row: {
          collaboration_open: boolean
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          idea_type: string | null
          problem_statement: string | null
          proposed_solution: string | null
          roles_needed: string[]
          stage: string
          target_audience: string | null
        }
        ComputedFields: never
        Insert: {
          collaboration_open?: boolean
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          idea_type?: string | null
          problem_statement?: string | null
          proposed_solution?: string | null
          roles_needed?: string[]
          stage?: string
          target_audience?: string | null
        }
        Update: {
          collaboration_open?: boolean
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          idea_type?: string | null
          problem_statement?: string | null
          proposed_solution?: string | null
          roles_needed?: string[]
          stage?: string
          target_audience?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "idea_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "idea_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "idea_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      institution_memberships: {
        Row: {
          institution_id: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          institution_id: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          institution_id?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "institution_memberships_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      institutions: {
        Row: {
          affiliated_university: string | null
          aishe_code: string
          college_type: string | null
          created_at: string | null
          district: string | null
          id: string
          is_active: boolean
          location: string | null
          management: string | null
          name: string
          state: string | null
          university_type: string | null
          updated_at: string | null
          website: string | null
          year_of_establishment: number | null
        }
        ComputedFields: never
        Insert: {
          affiliated_university?: string | null
          aishe_code: string
          college_type?: string | null
          created_at?: string | null
          district?: string | null
          id?: string
          is_active?: boolean
          location?: string | null
          management?: string | null
          name: string
          state?: string | null
          university_type?: string | null
          updated_at?: string | null
          website?: string | null
          year_of_establishment?: number | null
        }
        Update: {
          affiliated_university?: string | null
          aishe_code?: string
          college_type?: string | null
          created_at?: string | null
          district?: string | null
          id?: string
          is_active?: boolean
          location?: string | null
          management?: string | null
          name?: string
          state?: string | null
          university_type?: string | null
          updated_at?: string | null
          website?: string | null
          year_of_establishment?: number | null
        }
        Relationships: []
      }
      message_pins: {
        Row: {
          conversation_id: string
          created_at: string
          message_id: string
          pinned_by: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          message_id: string
          pinned_by: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          message_id?: string
          pinned_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_pins_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_pins_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          created_at: string
          message_id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          reaction: string
          user_id: string
        }
        Update: {
          created_at?: string
          message_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_stars: {
        Row: {
          created_at: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_stars_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_user_deletions: {
        Row: {
          deleted_at: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          message_id: string
          user_id: string
        }
        Update: {
          deleted_at?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_user_deletions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          client_message_id: string | null
          content: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          client_message_id?: string | null
          content: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          client_message_id?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          sender_id?: string
        }
        Relationships: []
      }
      migration_content_map: {
        Row: {
          content_id: string
          source_id: string
          source_schema: string
          source_table: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          source_id: string
          source_schema?: string
          source_table: string
        }
        Update: {
          content_id?: string
          source_id?: string
          source_schema?: string
          source_table?: string
        }
        Relationships: [
          {
            foreignKeyName: "migration_content_map_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "migration_content_map_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "migration_content_map_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          action_type: string
          created_at: string
          id: string
          moderator_id: string
          reason: string | null
          report_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          moderator_id: string
          reason?: string | null
          report_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          moderator_id?: string
          reason?: string | null
          report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_actions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "my_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          event_type: string
          id: string
          is_read: boolean
          recipient_id: string
          target_path: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          event_type: string
          id?: string
          is_read?: boolean
          recipient_id: string
          target_path?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          event_type?: string
          id?: string
          is_read?: boolean
          recipient_id?: string
          target_path?: string | null
          title?: string
        }
        Relationships: []
      }
      open_to_teams_evidence: {
        Row: {
          content_id: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          sort_order?: number
          user_id: string
        }
        Update: {
          content_id?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "open_to_teams_evidence_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_to_teams_evidence_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_to_teams_evidence_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_to_teams_evidence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "open_to_teams_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      open_to_teams_profiles: {
        Row: {
          available_from: string | null
          available_until: string | null
          collaboration_preferences: string[]
          contribution_preferences: string | null
          desired_roles: string[]
          discoverable: boolean
          hackathon_experience: string | null
          headline: string
          hours_per_week_max: number | null
          hours_per_week_min: number | null
          interests: string[]
          introduction: string
          skills: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          available_from?: string | null
          available_until?: string | null
          collaboration_preferences?: string[]
          contribution_preferences?: string | null
          desired_roles?: string[]
          discoverable?: boolean
          hackathon_experience?: string | null
          headline?: string
          hours_per_week_max?: number | null
          hours_per_week_min?: number | null
          interests?: string[]
          introduction?: string
          skills?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          available_from?: string | null
          available_until?: string | null
          collaboration_preferences?: string[]
          contribution_preferences?: string | null
          desired_roles?: string[]
          discoverable?: boolean
          hackathon_experience?: string | null
          headline?: string
          hours_per_week_max?: number | null
          hours_per_week_min?: number | null
          interests?: string[]
          introduction?: string
          skills?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      poll_details: {
        Row: {
          closes_at: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          external_url: string | null
          poll_mode: string
          results_visibility: string
        }
        ComputedFields: never
        Insert: {
          closes_at?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          external_url?: string | null
          poll_mode?: string
          results_visibility?: string
        }
        Update: {
          closes_at?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          external_url?: string | null
          poll_mode?: string
          results_visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "poll_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "poll_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      poll_options: {
        Row: {
          id: string
          option_text: string
          poll_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          option_text: string
          poll_id: string
          position: number
        }
        Update: {
          id?: string
          option_text?: string
          poll_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "poll_options_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "poll_details"
            referencedColumns: ["content_id"]
          },
        ]
      }
      poll_votes: {
        Row: {
          created_at: string
          option_id: string
          poll_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          option_id: string
          poll_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          option_id?: string
          poll_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_option_id_fkey"
            columns: ["poll_id", "option_id"]
            isOneToOne: false
            referencedRelation: "poll_options"
            referencedColumns: ["poll_id", "id"]
          },
        ]
      }
      problem_details: {
        Row: {
          accepted_solution_id: string | null
          agreed_deadline_at: string | null
          agreed_reward_amount: number | null
          agreed_reward_description: string | null
          agreement_confirmed_by_owner_at: string | null
          agreement_confirmed_by_solver_at: string | null
          bounty_status: string
          completion_confirmed_at: string | null
          constraints: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          context: string | null
          deadline_at: string | null
          deliverables: string | null
          difficulty: string | null
          domain: string | null
          expected_outcome: string | null
          problem_type: string | null
          required_skills: string[]
          resolution_status: string
          reward_amount: number | null
          reward_currency: string
          reward_description: string | null
          reward_fulfillment_status: string
          reward_negotiable: boolean
          reward_type: string
          selected_solution_id: string | null
          selected_solver_id: string | null
          success_criteria: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_solution_id?: string | null
          agreed_deadline_at?: string | null
          agreed_reward_amount?: number | null
          agreed_reward_description?: string | null
          agreement_confirmed_by_owner_at?: string | null
          agreement_confirmed_by_solver_at?: string | null
          bounty_status?: string
          completion_confirmed_at?: string | null
          constraints?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          context?: string | null
          deadline_at?: string | null
          deliverables?: string | null
          difficulty?: string | null
          domain?: string | null
          expected_outcome?: string | null
          problem_type?: string | null
          required_skills?: string[]
          resolution_status?: string
          reward_amount?: number | null
          reward_currency?: string
          reward_description?: string | null
          reward_fulfillment_status?: string
          reward_negotiable?: boolean
          reward_type?: string
          selected_solution_id?: string | null
          selected_solver_id?: string | null
          success_criteria?: string | null
        }
        Update: {
          accepted_solution_id?: string | null
          agreed_deadline_at?: string | null
          agreed_reward_amount?: number | null
          agreed_reward_description?: string | null
          agreement_confirmed_by_owner_at?: string | null
          agreement_confirmed_by_solver_at?: string | null
          bounty_status?: string
          completion_confirmed_at?: string | null
          constraints?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          context?: string | null
          deadline_at?: string | null
          deliverables?: string | null
          difficulty?: string | null
          domain?: string | null
          expected_outcome?: string | null
          problem_type?: string | null
          required_skills?: string[]
          resolution_status?: string
          reward_amount?: number | null
          reward_currency?: string
          reward_description?: string | null
          reward_fulfillment_status?: string
          reward_negotiable?: boolean
          reward_type?: string
          selected_solution_id?: string | null
          selected_solver_id?: string | null
          success_criteria?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "problem_bounty_selected_solution_fk"
            columns: ["content_id", "selected_solution_id"]
            isOneToOne: false
            referencedRelation: "problem_solutions"
            referencedColumns: ["problem_id", "id"]
          },
          {
            foreignKeyName: "problem_details_content_id_accepted_solution_id_fkey"
            columns: ["content_id", "accepted_solution_id"]
            isOneToOne: false
            referencedRelation: "problem_solutions"
            referencedColumns: ["problem_id", "id"]
          },
          {
            foreignKeyName: "problem_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "problem_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "problem_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      problem_solutions: {
        Row: {
          agreed_at: string | null
          author_id: string
          availability_note: string | null
          body: string
          completion_evidence_url: string | null
          created_at: string
          estimated_delivery_days: number | null
          evidence_url: string | null
          id: string
          problem_id: string
          proposal_status: string | null
          proposed_approach: string | null
          proposed_reward_amount: number | null
          proposed_reward_description: string | null
          status: string
          submission_type: string
          title: string | null
          updated_at: string
          work_submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string | null
          author_id: string
          availability_note?: string | null
          body: string
          completion_evidence_url?: string | null
          created_at?: string
          estimated_delivery_days?: number | null
          evidence_url?: string | null
          id?: string
          problem_id: string
          proposal_status?: string | null
          proposed_approach?: string | null
          proposed_reward_amount?: number | null
          proposed_reward_description?: string | null
          status?: string
          submission_type?: string
          title?: string | null
          updated_at?: string
          work_submitted_at?: string | null
        }
        Update: {
          agreed_at?: string | null
          author_id?: string
          availability_note?: string | null
          body?: string
          completion_evidence_url?: string | null
          created_at?: string
          estimated_delivery_days?: number | null
          evidence_url?: string | null
          id?: string
          problem_id?: string
          proposal_status?: string | null
          proposed_approach?: string | null
          proposed_reward_amount?: number | null
          proposed_reward_description?: string | null
          status?: string
          submission_type?: string
          title?: string | null
          updated_at?: string
          work_submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "problem_solutions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problem_details"
            referencedColumns: ["content_id"]
          },
        ]
      }
      profile_education_history: {
        Row: {
          created_at: string
          description: string
          end_date: string | null
          field_of_study: string
          id: string
          institution_name: string
          qualification: string
          start_date: string | null
          updated_at: string
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          end_date?: string | null
          field_of_study?: string
          id?: string
          institution_name: string
          qualification: string
          start_date?: string | null
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          description?: string
          end_date?: string | null
          field_of_study?: string
          id?: string
          institution_name?: string
          qualification?: string
          start_date?: string | null
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: []
      }
      profile_experience_attachments: {
        Row: {
          attachment_kind: string
          created_at: string
          experience_id: string
          file_size_bytes: number
          id: string
          mime_type: string
          original_filename: string | null
          owner_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          attachment_kind: string
          created_at?: string
          experience_id: string
          file_size_bytes: number
          id?: string
          mime_type: string
          original_filename?: string | null
          owner_id: string
          storage_path: string
        }
        Update: {
          attachment_kind?: string
          created_at?: string
          experience_id?: string
          file_size_bytes?: number
          id?: string
          mime_type?: string
          original_filename?: string | null
          owner_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_experience_attachments_experience_id_fkey"
            columns: ["experience_id"]
            isOneToOne: false
            referencedRelation: "profile_experiences"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_experiences: {
        Row: {
          category: string
          created_at: string
          credential_id: string | null
          credential_url: string | null
          description: string | null
          end_date: string | null
          id: string
          organization: string | null
          removed_at: string | null
          role_title: string | null
          source_content_id: string | null
          source_work_experience_id: string | null
          start_date: string | null
          title: string
          updated_at: string
          user_id: string
          verification_status: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          credential_id?: string | null
          credential_url?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          organization?: string | null
          removed_at?: string | null
          role_title?: string | null
          source_content_id?: string | null
          source_work_experience_id?: string | null
          start_date?: string | null
          title: string
          updated_at?: string
          user_id?: string
          verification_status?: string
          visibility?: string
        }
        Update: {
          category?: string
          created_at?: string
          credential_id?: string | null
          credential_url?: string | null
          description?: string | null
          end_date?: string | null
          id?: string
          organization?: string | null
          removed_at?: string | null
          role_title?: string | null
          source_content_id?: string | null
          source_work_experience_id?: string | null
          start_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          verification_status?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_experiences_source_content_id_fkey"
            columns: ["source_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_experiences_source_content_id_fkey"
            columns: ["source_content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_experiences_source_content_id_fkey"
            columns: ["source_content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_experiences_source_work_experience_id_fkey"
            columns: ["source_work_experience_id"]
            isOneToOne: false
            referencedRelation: "work_experience"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_featured_items: {
        Row: {
          content_id: string
          position: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          position: number
          user_id: string
        }
        Update: {
          content_id?: string
          position?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_featured_items_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_featured_items_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_featured_items_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_links: {
        Row: {
          id: string
          link_type: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          link_type: string
          url: string
          user_id: string
        }
        Update: {
          id?: string
          link_type?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      profile_taxonomy_options: {
        Row: {
          domain_key: string
          domain_label: string
          option_type: string
          label: string
        }
        Insert: {
          domain_key: string
          domain_label: string
          option_type: string
          label: string
        }
        Update: {
          domain_key?: string
          domain_label?: string
          option_type?: string
          label?: string
        }
        Relationships: []
      }
      profile_portfolio_details: {
        Row: {
          background: string | null
          career_goals: string | null
          career_interests: string[]
          cgpa: number | null
          cgpa_public: boolean
          cgpa_scale: number
          education_notes: string | null
          preferred_roles: string[]
          strengths: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          background?: string | null
          career_goals?: string | null
          career_interests?: string[]
          cgpa?: number | null
          cgpa_public?: boolean
          cgpa_scale?: number
          education_notes?: string | null
          preferred_roles?: string[]
          strengths?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          background?: string | null
          career_goals?: string | null
          career_interests?: string[]
          cgpa?: number | null
          cgpa_public?: boolean
          cgpa_scale?: number
          education_notes?: string | null
          preferred_roles?: string[]
          strengths?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profile_portfolio_projects: {
        Row: {
          created_at: string
          demo_url: string | null
          github_repository_full_name: string | null
          github_repository_id: number | null
          id: string
          position: number
          project_url: string | null
          role_title: string | null
          source_content_id: string | null
          source_type: string
          summary: string | null
          technologies: string[]
          title: string
          updated_at: string
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          demo_url?: string | null
          github_repository_full_name?: string | null
          github_repository_id?: number | null
          id?: string
          position: number
          project_url?: string | null
          role_title?: string | null
          source_content_id?: string | null
          source_type?: string
          summary?: string | null
          technologies?: string[]
          title: string
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          demo_url?: string | null
          github_repository_full_name?: string | null
          github_repository_id?: number | null
          id?: string
          position?: number
          project_url?: string | null
          role_title?: string | null
          source_content_id?: string | null
          source_type?: string
          summary?: string | null
          technologies?: string[]
          title?: string
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_portfolio_projects_source_content_id_fkey"
            columns: ["source_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_portfolio_projects_source_content_id_fkey"
            columns: ["source_content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_portfolio_projects_source_content_id_fkey"
            columns: ["source_content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_private: {
        Row: {
          college_email: string | null
          created_at: string
          date_of_birth: string | null
          id: string
          phone_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          college_email?: string | null
          created_at?: string
          date_of_birth?: string | null
          id: string
          phone_number?: string | null
          updated_at?: string
        }
        Update: {
          college_email?: string | null
          created_at?: string
          date_of_birth?: string | null
          id?: string
          phone_number?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profile_skills: {
        Row: {
          proficiency: string | null
          skill_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          proficiency?: string | null
          skill_id: string
          user_id: string
        }
        Update: {
          proficiency?: string | null
          skill_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          auth_user_id: string
          avatar_url: string | null
          bio: string | null
          branch: string | null
          college: string | null
          created_at: string
          degree: string | null
          first_name: string | null
          github_url: string | null
          graduation_year: number | null
          id: string
          interests: string[] | null
          last_name: string | null
          linkedin_url: string | null
          middle_name: string | null
          onboarding_completed: boolean
          open_to_teams: boolean
          phone_number: string | null
          portfolio_url: string | null
          skills: string[] | null
          study_year: string | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          avatar_url?: string | null
          bio?: string | null
          branch?: string | null
          college?: string | null
          created_at?: string
          degree?: string | null
          first_name?: string | null
          github_url?: string | null
          graduation_year?: number | null
          id?: string
          interests?: string[] | null
          last_name?: string | null
          linkedin_url?: string | null
          middle_name?: string | null
          onboarding_completed?: boolean
          open_to_teams?: boolean
          phone_number?: string | null
          portfolio_url?: string | null
          skills?: string[] | null
          study_year?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          auth_user_id?: string
          avatar_url?: string | null
          bio?: string | null
          branch?: string | null
          college?: string | null
          created_at?: string
          degree?: string | null
          first_name?: string | null
          github_url?: string | null
          graduation_year?: number | null
          id?: string
          interests?: string[] | null
          last_name?: string | null
          linkedin_url?: string | null
          middle_name?: string | null
          onboarding_completed?: boolean
          open_to_teams?: boolean
          phone_number?: string | null
          portfolio_url?: string | null
          skills?: string[] | null
          study_year?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      project_details: {
        Row: {
          collaboration_open: boolean
          completed_at: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          demo_url: string | null
          github_url: string | null
          project_status: string
          roles_needed: string[]
          started_at: string | null
        }
        ComputedFields: never
        Insert: {
          collaboration_open?: boolean
          completed_at?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          demo_url?: string | null
          github_url?: string | null
          project_status?: string
          roles_needed?: string[]
          started_at?: string | null
        }
        Update: {
          collaboration_open?: boolean
          completed_at?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          demo_url?: string | null
          github_url?: string | null
          project_status?: string
          roles_needed?: string[]
          started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "project_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "project_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      reactions: {
        Row: {
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          reaction_type: string
          user_id: string
        }
        Update: {
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          created_at?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "reactions_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "reactions_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      reports: {
        Row: {
          attachment_id: string | null
          comment_id: string | null
          content_id: string | null
          created_at: string
          details: string | null
          id: string
          message_id: string | null
          reason: string
          reported_user_id: string | null
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          solution_id: string | null
          status: string
          tool_id: string | null
          tool_review_id: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_id?: string | null
          comment_id?: string | null
          content_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason: string
          reported_user_id?: string | null
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          solution_id?: string | null
          status?: string
          tool_id?: string | null
          tool_review_id?: string | null
        }
        Update: {
          attachment_id?: string | null
          comment_id?: string | null
          content_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          solution_id?: string | null
          status?: string
          tool_id?: string | null
          tool_review_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_attachment_id_fkey"
            columns: ["attachment_id"]
            isOneToOne: false
            referencedRelation: "attachments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_solution_id_fkey"
            columns: ["solution_id"]
            isOneToOne: false
            referencedRelation: "problem_solutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tool_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_tool_review_id_fkey"
            columns: ["tool_review_id"]
            isOneToOne: false
            referencedRelation: "tool_review_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_tool_review_id_fkey"
            columns: ["tool_review_id"]
            isOneToOne: false
            referencedRelation: "tool_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_details: {
        Row: {
          chatgpt_link: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          degree: string | null
          external_file_id: string | null
          external_url: string | null
          institution_id: string | null
          legacy_college: string | null
          resource_type: string
          semester: string | null
          study_year: number | null
          subject: string | null
          youtube_link: string | null
        }
        ComputedFields: never
        Insert: {
          chatgpt_link?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          degree?: string | null
          external_file_id?: string | null
          external_url?: string | null
          institution_id?: string | null
          legacy_college?: string | null
          resource_type: string
          semester?: string | null
          study_year?: number | null
          subject?: string | null
          youtube_link?: string | null
        }
        Update: {
          chatgpt_link?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          degree?: string | null
          external_file_id?: string | null
          external_url?: string | null
          institution_id?: string | null
          legacy_college?: string | null
          resource_type?: string
          semester?: string | null
          study_year?: number | null
          subject?: string | null
          youtube_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resource_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "resource_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "resource_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "resource_details_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      search_history: {
        Row: {
          last_searched_at: string
          query: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_searched_at?: string
          query: string
          user_id?: string
        }
        Update: {
          last_searched_at?: string
          query?: string
          user_id?: string
        }
        Relationships: []
      }
      service_details: {
        Row: {
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          currency: string
          deliverables: string | null
          delivery_days_max: number | null
          delivery_days_min: number | null
          delivery_mode: string
          exclusions: string | null
          is_available: boolean
          price_amount: number | null
          pricing_type: string
          revisions_included: number | null
          skills: string[]
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          currency?: string
          deliverables?: string | null
          delivery_days_max?: number | null
          delivery_days_min?: number | null
          delivery_mode?: string
          exclusions?: string | null
          is_available?: boolean
          price_amount?: number | null
          pricing_type?: string
          revisions_included?: number | null
          skills?: string[]
        }
        Update: {
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          currency?: string
          deliverables?: string | null
          delivery_days_max?: number | null
          delivery_days_min?: number | null
          delivery_mode?: string
          exclusions?: string | null
          is_available?: boolean
          price_amount?: number | null
          pricing_type?: string
          revisions_included?: number | null
          skills?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "service_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "service_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "service_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
        ]
      }
      service_interest_requests: {
        Row: {
          created_at: string
          id: string
          message: string
          requester_id: string
          responded_at: string | null
          service_content_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          requester_id: string
          responded_at?: string | null
          service_content_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          requester_id?: string
          responded_at?: string | null
          service_content_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_interest_requests_service_content_id_fkey"
            columns: ["service_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_interest_requests_service_content_id_fkey"
            columns: ["service_content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_interest_requests_service_content_id_fkey"
            columns: ["service_content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      service_portfolio_evidence: {
        Row: {
          created_at: string
          evidence_content_id: string
          id: string
          service_content_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evidence_content_id: string
          id?: string
          service_content_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          evidence_content_id?: string
          id?: string
          service_content_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_portfolio_evidence_evidence_content_id_fkey"
            columns: ["evidence_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_portfolio_evidence_evidence_content_id_fkey"
            columns: ["evidence_content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_portfolio_evidence_evidence_content_id_fkey"
            columns: ["evidence_content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_portfolio_evidence_service_content_id_fkey"
            columns: ["service_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_portfolio_evidence_service_content_id_fkey"
            columns: ["service_content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_portfolio_evidence_service_content_id_fkey"
            columns: ["service_content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
        ]
      }
      skills: {
        Row: {
          id: string
          name: string
          normalized_name: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          normalized_name?: never
        }
        Update: {
          id?: string
          name?: string
          normalized_name?: never
        }
        Relationships: []
      }
      tags: {
        Row: {
          id: string
          name: string
          normalized_name: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          normalized_name?: never
        }
        Update: {
          id?: string
          name?: string
          normalized_name?: never
        }
        Relationships: []
      }
      team_invitations: {
        Row: {
          created_at: string
          id: string
          message: string
          opening_content_id: string | null
          proposed_role: string
          recipient_id: string
          responded_at: string | null
          sender_id: string
          status: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          opening_content_id?: string | null
          proposed_role: string
          recipient_id: string
          responded_at?: string | null
          sender_id: string
          status?: string
          team_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          opening_content_id?: string | null
          proposed_role?: string
          recipient_id?: string
          responded_at?: string | null
          sender_id?: string
          status?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invitations_opening_content_id_fkey"
            columns: ["opening_content_id"]
            isOneToOne: false
            referencedRelation: "team_opening_details"
            referencedColumns: ["content_id"]
          },
          {
            foreignKeyName: "team_invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          joined_at: string
          role: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          role?: string
          team_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          role?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_opening_details: {
        Row: {
          application_deadline: string | null
          application_instructions: string | null
          attendance_requirements: string | null
          content_id: string
          content_type: Database["studos_v2"]["Enums"]["content_kind"]
          credit_and_ownership_terms: string | null
          eligibility_requirements: string | null
          event_ends_at: string | null
          event_format: string | null
          event_location: string | null
          event_name: string
          event_organizer: string | null
          event_starts_at: string | null
          event_url: string | null
          expense_terms: string | null
          hours_per_week_max: number | null
          hours_per_week_min: number | null
          meeting_schedule: string | null
          opening_status: string
          positions_available: number
          preferred_skills: string[]
          preparation_ends_at: string | null
          preparation_starts_at: string | null
          project_stage: string | null
          project_summary: string | null
          required_skills: string[]
          responsibilities: string | null
          role_title: string
          team_expectations: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          application_deadline?: string | null
          application_instructions?: string | null
          attendance_requirements?: string | null
          content_id: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          credit_and_ownership_terms?: string | null
          eligibility_requirements?: string | null
          event_ends_at?: string | null
          event_format?: string | null
          event_location?: string | null
          event_name: string
          event_organizer?: string | null
          event_starts_at?: string | null
          event_url?: string | null
          expense_terms?: string | null
          hours_per_week_max?: number | null
          hours_per_week_min?: number | null
          meeting_schedule?: string | null
          opening_status?: string
          positions_available: number
          preferred_skills?: string[]
          preparation_ends_at?: string | null
          preparation_starts_at?: string | null
          project_stage?: string | null
          project_summary?: string | null
          required_skills?: string[]
          responsibilities?: string | null
          role_title: string
          team_expectations?: string | null
          team_id?: string | null
        }
        Update: {
          application_deadline?: string | null
          application_instructions?: string | null
          attendance_requirements?: string | null
          content_id?: string
          content_type?: Database["studos_v2"]["Enums"]["content_kind"]
          credit_and_ownership_terms?: string | null
          eligibility_requirements?: string | null
          event_ends_at?: string | null
          event_format?: string | null
          event_location?: string | null
          event_name?: string
          event_organizer?: string | null
          event_starts_at?: string | null
          event_url?: string | null
          expense_terms?: string | null
          hours_per_week_max?: number | null
          hours_per_week_min?: number | null
          meeting_schedule?: string | null
          opening_status?: string
          positions_available?: number
          preferred_skills?: string[]
          preparation_ends_at?: string | null
          preparation_starts_at?: string | null
          project_stage?: string | null
          project_summary?: string | null
          required_skills?: string[]
          responsibilities?: string | null
          role_title?: string
          team_expectations?: string | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_opening_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "team_opening_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "team_opening_details_content_id_content_type_fkey"
            columns: ["content_id", "content_type"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id", "content_type"]
          },
          {
            foreignKeyName: "team_opening_details_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          id: string
          owner_id: string
          payload: NonNullable<Json>
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          owner_id: string
          payload?: NonNullable<Json>
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          id?: string
          owner_id?: string
          payload?: NonNullable<Json>
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      tool_bookmarks: {
        Row: {
          created_at: string
          tool_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          tool_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          tool_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_bookmarks_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tool_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_bookmarks_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tool_categories: {
        Row: {
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          slug: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      tool_category_links: {
        Row: {
          category_id: string
          tool_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          tool_id: string
        }
        Update: {
          category_id?: string
          tool_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_category_links_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "tool_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_category_links_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tool_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_category_links_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tool_helpful_votes: {
        Row: {
          created_at: string
          tool_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          tool_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          tool_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_helpful_votes_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tool_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_helpful_votes_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tool_offers: {
        Row: {
          description: string | null
          eligibility: string | null
          expires_at: string | null
          id: string
          last_verified_at: string | null
          redemption_url: string | null
          submitted_by: string | null
          title: string
          tool_id: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          eligibility?: string | null
          expires_at?: string | null
          id?: string
          last_verified_at?: string | null
          redemption_url?: string | null
          submitted_by?: string | null
          title: string
          tool_id: string
          verification_status?: string
        }
        Update: {
          description?: string | null
          eligibility?: string | null
          expires_at?: string | null
          id?: string
          last_verified_at?: string | null
          redemption_url?: string | null
          submitted_by?: string | null
          title?: string
          tool_id?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "tool_offers_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tool_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_offers_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tool_reviews: {
        Row: {
          author_id: string
          created_at: string
          id: string
          rating: number
          review_text: string
          status: string
          tool_id: string
          updated_at: string
          use_case: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          created_at?: string
          id?: string
          rating: number
          review_text: string
          status?: string
          tool_id: string
          updated_at?: string
          use_case?: string | null
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          rating?: number
          review_text?: string
          status?: string
          tool_id?: string
          updated_at?: string
          use_case?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tool_reviews_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tool_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_reviews_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
      tools: {
        Row: {
          created_at: string
          description: string
          helpful_count: number
          id: string
          logo_url: string | null
          name: string
          pricing_details: string | null
          pricing_model: string | null
          slug: string
          submitted_by: string | null
          updated_at: string
          use_cases: string | null
          verification_status: string
          website_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          helpful_count?: number
          id?: string
          logo_url?: string | null
          name: string
          pricing_details?: string | null
          pricing_model?: string | null
          slug: string
          submitted_by?: string | null
          updated_at?: string
          use_cases?: string | null
          verification_status?: string
          website_url: string
        }
        Update: {
          created_at?: string
          description?: string
          helpful_count?: number
          id?: string
          logo_url?: string | null
          name?: string
          pricing_details?: string | null
          pricing_model?: string | null
          slug?: string
          submitted_by?: string | null
          updated_at?: string
          use_cases?: string | null
          verification_status?: string
          website_url?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      user_chat_settings: {
        Row: {
          allow_requests: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allow_requests?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          allow_requests?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_mutes: {
        Row: {
          created_at: string
          muted_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          muted_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          muted_id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          allow_comments: boolean
          allow_team_invitations: boolean
          portfolio_public: boolean
          preferences: NonNullable<Json>
          profile_visibility: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allow_comments?: boolean
          allow_team_invitations?: boolean
          portfolio_public?: boolean
          preferences?: NonNullable<Json>
          profile_visibility?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allow_comments?: boolean
          allow_team_invitations?: boolean
          portfolio_public?: boolean
          preferences?: NonNullable<Json>
          profile_visibility?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      grabcad_portfolio_cache: {
        Row: {
          analytics: Json
          fetched_at: string
          grabcad_username: string
          profile_url: string
          projects: Json
          published: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          analytics?: Json
          fetched_at?: string
          grabcad_username: string
          profile_url: string
          projects?: Json
          published?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          analytics?: Json
          fetched_at?: string
          grabcad_username?: string
          profile_url?: string
          projects?: Json
          published?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      work_completions: {
        Row: {
          confirmed_a_at: string | null
          confirmed_b_at: string | null
          content_id: string | null
          created_at: string
          id: string
          participant_a: string
          participant_b: string
          service_request_id: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          confirmed_a_at?: string | null
          confirmed_b_at?: string | null
          content_id?: string | null
          created_at?: string
          id?: string
          participant_a: string
          participant_b: string
          service_request_id?: string | null
          team_id?: string | null
        }
        Update: {
          confirmed_a_at?: string | null
          confirmed_b_at?: string | null
          content_id?: string | null
          created_at?: string
          id?: string
          participant_a?: string
          participant_b?: string
          service_request_id?: string | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_completions_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_completions_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_content"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_completions_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "my_recently_viewed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_completions_service_request_id_fkey"
            columns: ["service_request_id"]
            isOneToOne: false
            referencedRelation: "service_interest_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_completions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      work_experience: {
        Row: {
          created_at: string
          description: string
          end_date: string | null
          experience_kind: string
          id: string
          organization: string
          removed_at: string | null
          role_title: string
          start_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          end_date?: string | null
          experience_kind: string
          id: string
          organization: string
          removed_at?: string | null
          role_title: string
          start_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          end_date?: string | null
          experience_kind?: string
          id?: string
          organization?: string
          removed_at?: string | null
          role_title?: string
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      work_review_reports: {
        Row: {
          created_at: string
          id: string
          reason: string
          reporter_id: string
          review_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason: string
          reporter_id: string
          review_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          reporter_id?: string
          review_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_review_reports_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "work_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      work_reviews: {
        Row: {
          communication_rating: number | null
          completion_id: string
          created_at: string
          id: string
          overall_rating: number
          reliability_rating: number | null
          response_text: string | null
          review_text: string
          reviewee_id: string
          reviewer_id: string
          status: string
          teamwork_rating: number | null
          technical_rating: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          communication_rating?: number | null
          completion_id: string
          created_at?: string
          id?: string
          overall_rating: number
          reliability_rating?: number | null
          response_text?: string | null
          review_text: string
          reviewee_id: string
          reviewer_id: string
          status?: string
          teamwork_rating?: number | null
          technical_rating?: number | null
          updated_at?: string
        }
        Update: {
          communication_rating?: number | null
          completion_id?: string
          created_at?: string
          id?: string
          overall_rating?: number
          reliability_rating?: number | null
          response_text?: string | null
          review_text?: string
          reviewee_id?: string
          reviewer_id?: string
          status?: string
          teamwork_rating?: number | null
          technical_rating?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_reviews_completion_id_fkey"
            columns: ["completion_id"]
            isOneToOne: false
            referencedRelation: "work_completions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      my_activity_notifications: {
        Row: {
          actor_avatar_url: string | null
          actor_id: string | null
          actor_name: string | null
          body: string | null
          content_id: string | null
          created_at: string | null
          entity_id: string | null
          entity_type: string | null
          event_type: string | null
          id: string | null
          is_read: boolean | null
          recipient_id: string | null
          target_path: string | null
          title: string | null
        }
        Relationships: []
      }
      my_activity: {
        Row: {
          activity_type: string | null
          content_type: string | null
          detail: string | null
          item_id: string | null
          occurred_at: string | null
          status: string | null
          target_id: string | null
          title: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_collaboration_activity: {
        Row: {
          activity_type: string | null
          direction: string | null
          item_id: string | null
          occurred_at: string | null
          status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_collection_items: {
        Row: {
          added_at: string | null
          collection_id: string | null
          content_type: string | null
          description: string | null
          item_id: string | null
          item_kind: string | null
          title: string | null
          website_url: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_content: {
        Row: {
          content_type: Database["studos_v2"]["Enums"]["content_kind"] | null
          created_at: string | null
          description: string | null
          id: string | null
          published_at: string | null
          status: Database["studos_v2"]["Enums"]["publication_state"] | null
          title: string | null
          updated_at: string | null
          visibility: Database["studos_v2"]["Enums"]["visibility_kind"] | null
        }
        ComputedFields: never
        Insert: {
          content_type?: Database["studos_v2"]["Enums"]["content_kind"] | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          published_at?: string | null
          status?: Database["studos_v2"]["Enums"]["publication_state"] | null
          title?: string | null
          updated_at?: string | null
          visibility?: Database["studos_v2"]["Enums"]["visibility_kind"] | null
        }
        Update: {
          content_type?: Database["studos_v2"]["Enums"]["content_kind"] | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          published_at?: string | null
          status?: Database["studos_v2"]["Enums"]["publication_state"] | null
          title?: string | null
          updated_at?: string | null
          visibility?: Database["studos_v2"]["Enums"]["visibility_kind"] | null
        }
        Relationships: []
      }
      my_profile_preferences: {
        Row: {
          preferences: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_profile_privacy: {
        Row: {
          allow_comments: boolean | null
          allow_team_invitations: boolean | null
          portfolio_public: boolean | null
          profile_visibility: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_recently_viewed: {
        Row: {
          content_type: Database["studos_v2"]["Enums"]["content_kind"] | null
          description: string | null
          id: string | null
          last_viewed_at: string | null
          title: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_reports: {
        Row: {
          created_at: string | null
          details: string | null
          id: string | null
          reason: string | null
          reviewed_at: string | null
          status: string | null
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          details?: string | null
          id?: string | null
          reason?: string | null
          reviewed_at?: string | null
          status?: string | null
          target_id?: never
          target_type?: never
        }
        Update: {
          created_at?: string | null
          details?: string | null
          id?: string | null
          reason?: string | null
          reviewed_at?: string | null
          status?: string | null
          target_id?: never
          target_type?: never
        }
        Relationships: []
      }
      my_saved_items: {
        Row: {
          content_type: string | null
          description: string | null
          item_id: string | null
          item_kind: string | null
          saved_at: string | null
          title: string | null
          website_url: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      tool_directory: {
        Row: {
          description: string | null
          helped_by_me: boolean | null
          helpful_count: number | null
          id: string | null
          logo_url: string | null
          name: string | null
          pricing_details: string | null
          pricing_model: string | null
          slug: string | null
          use_cases: string | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          helped_by_me?: never
          helpful_count?: number | null
          id?: string | null
          logo_url?: string | null
          name?: string | null
          pricing_details?: string | null
          pricing_model?: string | null
          slug?: string | null
          use_cases?: string | null
          website_url?: string | null
        }
        Update: {
          description?: string | null
          helped_by_me?: never
          helpful_count?: number | null
          id?: string | null
          logo_url?: string | null
          name?: string | null
          pricing_details?: string | null
          pricing_model?: string | null
          slug?: string | null
          use_cases?: string | null
          website_url?: string | null
        }
        Relationships: []
      }
      tool_review_feed: {
        Row: {
          author_avatar_url: string | null
          author_name: string | null
          created_at: string | null
          id: string | null
          is_mine: boolean | null
          rating: number | null
          review_text: string | null
          tool_id: string | null
          updated_at: string | null
          use_case: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "tool_reviews_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tool_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tool_reviews_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "tools"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      get_public_profile_career_interests: {
        Args: { p_user_ids: string[] }
        Returns: { auth_user_id: string; career_interests: string[] }[]
      }
      save_portfolio_background_goals: {
        Args: { p_background: string; p_strengths: string[]; p_career_goals: string }
        Returns: undefined
      }
      get_profile_trust_summaries: {
        Args: { p_user_ids: string[] }
        Returns: {
          user_id: string
          trust_score: number | null
          score_status: string
          simulated: boolean
          completed_works: number | null
          review_count: number | null
          average_peer_rating: number | null
          project_evidence_score: number | null
          peer_review_score: number | null
          reliability_score: number | null
          confidence: string | null
        }[]
      }
      get_skill_assessment_badges_v1: {
        Args: { p_user_ids: string[] }
        Returns: {
          user_id: string
          domain_key: string
          domain_name: string
          score: number
          correct_count: number
          question_count: number
          completed_at: string
          valid_until: string
        }[]
      }
      recommend_contents_v1: {
        Args: { p_surface: string; p_kind: string | null; p_limit: number; p_offset: number; p_personalized: boolean }
        Returns: { content_id: string; content_type: string; rank_score: number; reason: string | null }[]
      }
      grabcad_snapshot: {
        Args: { p_user_id: string }
        Returns: Json
      }
      grabcad_publish: {
        Args: { p_published: boolean }
        Returns: boolean
      }
      accept_problem_solution: {
        Args: { p_problem_id: string; p_solution_id: string }
        Returns: undefined
      }
      accept_team_invitation: {
        Args: { p_invitation_id: string }
        Returns: string
      }
      add_external_attachment: {
        Args: { p_id: string; p_name?: string; p_url: string }
        Returns: string
      }
      add_storage_attachment: {
        Args: {
          p_bucket: string
          p_file_size: number
          p_id: string
          p_mime_type: string
          p_name: string
          p_path: string
        }
        Returns: string
      }
      apply_team_opening_details: {
        Args: { p_details: Json; p_id: string }
        Returns: undefined
      }
      assert_service_detail_payload: {
        Args: { p_details: Json }
        Returns: undefined
      }
      bind_team_opening: {
        Args: { p_id: string; p_team_id: string }
        Returns: string
      }
      block_user: { Args: { p_blocked_id: string }; Returns: boolean }
      can_read_connect_availability: {
        Args: {
          p_available: boolean
          p_user_id: string
          p_visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: boolean
      }
      can_read_content: { Args: { p_id: string }; Returns: boolean }
      can_read_team_member: {
        Args: { p_member_id: string; p_team_id: string }
        Returns: boolean
      }
      cancel_message_request: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      cast_poll_vote: {
        Args: { p_option_id: string; p_poll_id: string }
        Returns: string
      }
      change_own_content_state: {
        Args: { p_action: string; p_content_id: string }
        Returns: string
      }
      check_collaboration_open: { Args: { p_id: string }; Returns: undefined }
      clear_profile_history: { Args: { p_kind: string }; Returns: undefined }
      close_connect_recruitment: { Args: { p_id: string }; Returns: string }
      close_team_opening: { Args: { p_id: string }; Returns: string }
      create_comment: {
        Args: { p_body: string; p_id: string; p_parent?: string }
        Returns: string
      }
      create_content: {
        Args: {
          p_description?: string
          p_details?: Json
          p_institution_id?: string
          p_kind: Database["studos_v2"]["Enums"]["content_kind"]
          p_options?: string[]
          p_title: string
          p_visibility?: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      create_formal_team: {
        Args: { p_payload?: Json; p_title: string; p_visibility?: string }
        Returns: string
      }
      create_message_request: {
        Args: { p_introductory_message?: string; p_recipient_id: string }
        Returns: string
      }
      create_team_match_opening: {
        Args: {
          p_description: string
          p_details?: Json
          p_event_name: string
          p_positions_available: number
          p_role_title: string
          p_skills: string[]
          p_team_id: string
          p_title: string
          p_visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      delete_message_for_everyone: {
        Args: { p_message_id: string }
        Returns: boolean
      }
      delete_message_for_me: {
        Args: { p_message_id: string }
        Returns: boolean
      }
      edit_comment: { Args: { p_body: string; p_id: string }; Returns: string }
      edit_connect_recruitment: {
        Args: {
          p_description: string
          p_domain: string
          p_event_name: string
          p_id: string
          p_positions: number
          p_roles: string[]
          p_skills: string[]
          p_stage: string
          p_tagline: string
          p_team_type: string
          p_title: string
          p_visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      edit_content: {
        Args: {
          p_category_id?: string
          p_description: string
          p_id: string
          p_title: string
        }
        Returns: string
      }
      edit_message: {
        Args: { p_body: string; p_message_id: string }
        Returns: boolean
      }
      edit_service: {
        Args: {
          p_category_id: string
          p_description: string
          p_details: Json
          p_id: string
          p_title: string
        }
        Returns: string
      }
      get_chat_request_preference: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      get_connect_recruitment_details: {
        Args: { p_ids: string[] }
        Returns: {
          content_id: string
          domain: string
          roles_required: string[]
          stage: string
          tagline: string
          team_type: string
        }[]
      }
      get_content_engagement: {
        Args: { p_content_ids: string[] }
        Returns: {
          comment_count: number
          content_id: string
          reaction_breakdown: Json
          reaction_count: number
        }[]
      }
      get_follow_counts: {
        Args: { p_user_id: string }
        Returns: {
          follower_count: number
          following_count: number
          is_following: boolean
        }[]
      }
      can_view_profile: { Args: { p_user_id: string }; Returns: boolean }
      list_profile_connections: {
        Args: {
          p_direction: string
          p_limit?: number
          p_offset?: number
          p_profile_user_id: string
          p_search?: string
        }
        Returns: {
          auth_user_id: string
          avatar_url: string
          branch: string
          college: string
          degree: string
          first_name: string
          follows_viewer: boolean
          id: string
          is_following: boolean
          last_name: string
          middle_name: string
          mutual_count: number
          mutual_names: string[]
          total_count: number
        }[]
      }
      get_follow_status: { Args: { p_user_id: string }; Returns: string }
      read_profile_preview: {
        Args: { p_user_id: string }
        Returns: { auth_user_id: string; avatar_url: string; branch: string; college: string; degree: string; first_name: string; last_name: string; middle_name: string; profile_visibility: string }[]
      }
      list_my_follow_requests: {
        Args: Record<PropertyKey, never>
        Returns: { avatar_url: string; branch: string; college: string; created_at: string; degree: string; first_name: string; last_name: string; middle_name: string; requester_id: string }[]
      }
      respond_to_follow_request: { Args: { p_accept: boolean; p_requester_id: string }; Returns: boolean }
      get_poll_results: {
        Args: { p_poll_id: string }
        Returns: {
          option_id: string
          option_text: string
          position: number
          vote_count: number
        }[]
      }
      get_tool_review_summaries: {
        Args: { p_tool_ids: string[] }
        Returns: {
          average_rating: number
          rating_breakdown: Json
          review_count: number
          tool_id: string
        }[]
      }
      is_safe_team_match_url: { Args: { p_url: string }; Returns: boolean }
      list_connect_availability: {
        Args: Record<PropertyKey, never>
        Returns: {
          collaboration_types: string[]
          domains: string[]
          introduction: string
          is_available: boolean
          skills: string[]
          updated_at: string
          user_id: string
          visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }[]
      }
      list_connect_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          recipient_id: string
          sender_id: string
          status: string
        }[]
      }
      list_my_blocked_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          blocked_at: string
          blocked_id: string
          display_name: string
        }[]
      }
      list_my_recoverable_content: {
        Args: Record<PropertyKey, never>
        Returns: {
          action: string
          changed_at: string
          content_id: string
          content_type: string
          previous_status: string
          title: string
        }[]
      }
      list_open_to_teams_discovery: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          user_id: string
        }[]
      }
      mark_conversation_read: {
        Args: { p_conversation_id: string; p_message_id?: string }
        Returns: boolean
      }
      open_accepted_service_conversation: {
        Args: { p_request_id: string }
        Returns: string
      }
      owns_content: { Args: { p_id: string }; Returns: boolean }
      publish_connect_recruitment: {
        Args: {
          p_description: string
          p_domain: string
          p_event_name: string
          p_positions: number
          p_request_key: string
          p_roles: string[]
          p_skills: string[]
          p_stage: string
          p_tagline: string
          p_team_type: string
          p_title: string
          p_visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      publish_content: { Args: { p_id: string }; Returns: string }
      put_work_experience: {
        Args: {
          p_description?: string
          p_end_date?: string
          p_id: string
          p_kind: string
          p_organization: string
          p_role_title: string
          p_start_date: string
        }
        Returns: string
      }
      put_profile_experience: {
        Args: {
          p_category: string
          p_credential_id?: string | null
          p_credential_url?: string | null
          p_description?: string | null
          p_end_date?: string | null
          p_id?: string | null
          p_organization?: string | null
          p_role_title?: string | null
          p_start_date?: string | null
          p_title: string
          p_visibility?: string
        }
        Returns: string
      }
      read_public_portfolio: { Args: { p_user_id: string }; Returns: Json }
      record_content_view: { Args: { p_content_id: string }; Returns: boolean }
      record_profile_search: { Args: { p_query: string }; Returns: boolean }
      remove_comment: { Args: { p_id: string }; Returns: string }
      remove_content: { Args: { p_id: string }; Returns: string }
      remove_profile_link: { Args: { p_link_id: string }; Returns: boolean }
      remove_profile_experience: { Args: { p_id: string }; Returns: string }
      remove_work_experience: { Args: { p_id: string }; Returns: string }
      reopen_team_opening: { Args: { p_id: string }; Returns: string }
      review_collaboration_request: {
        Args: { p_accept: boolean; p_request_id: string }
        Returns: undefined
      }
      review_connect_invitation: {
        Args: { p_accept: boolean; p_id: string }
        Returns: string
      }
      review_message_request: {
        Args: { p_accept: boolean; p_request_id: string }
        Returns: string
      }
      save_own_profile: {
        Args: { p_private: Json; p_profile: Json }
        Returns: boolean
      }
      send_connect_invitation: {
        Args: { p_recipient_id: string }
        Returns: string
      }
      send_conversation_message: {
        Args: {
          p_body: string
          p_client_message_id?: string
          p_conversation_id: string
        }
        Returns: Json
      }
      set_bookmark: {
        Args: { p_content_id: string; p_enabled: boolean }
        Returns: boolean
      }
      set_chat_request_preference: {
        Args: { p_enabled: boolean }
        Returns: boolean
      }
      set_comment_reaction: {
        Args: { p_enabled: boolean; p_id: string; p_type?: string }
        Returns: boolean
      }
      set_connect_availability: {
        Args: {
          p_collaboration_types: string[]
          p_domains: string[]
          p_introduction: string
          p_is_available: boolean
          p_skills: string[]
          p_visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      set_content_hidden: {
        Args: { p_content_id: string; p_enabled: boolean }
        Returns: boolean
      }
      set_content_metadata: {
        Args: {
          p_id: string
          p_relationship?: string
          p_skills: string[]
          p_tags: string[]
        }
        Returns: undefined
      }
      set_featured_items: {
        Args: { p_content_ids: string[] }
        Returns: undefined
      }
      set_follow: {
        Args: { p_enabled: boolean; p_user_id: string }
        Returns: boolean
      }
      set_profile_link: {
        Args: { p_link_id?: string; p_link_type: string; p_url: string }
        Returns: string
      }
      set_profile_preferences: { Args: { p_preferences: Json }; Returns: Json }
      set_profile_privacy: {
        Args: {
          p_allow_comments?: boolean
          p_allow_team_invitations?: boolean
          p_portfolio_public?: boolean
          p_visibility?: string
        }
        Returns: undefined
      }
      set_profile_skills: { Args: { p_skills: Json }; Returns: undefined }
      set_reaction: {
        Args: { p_content_id: string; p_enabled: boolean }
        Returns: boolean
      }
      set_service_portfolio_evidence: {
        Args: { p_evidence_ids: string[]; p_service_content_id: string }
        Returns: string[]
      }
      set_tool_bookmark: {
        Args: { p_enabled: boolean; p_tool_id: string }
        Returns: boolean
      }
      set_tool_helpful: {
        Args: { p_enabled: boolean; p_tool_id: string }
        Returns: boolean
      }
      set_user_mute: {
        Args: { p_enabled: boolean; p_user_id: string }
        Returns: boolean
      }
      submit_ai_tool: {
        Args: {
          p_description: string
          p_logo_url?: string
          p_name: string
          p_pricing?: string
          p_pricing_details?: string
          p_url: string
          p_use_cases?: string
        }
        Returns: string
      }
      submit_collaboration_request: {
        Args: {
          p_applicant_evidence_url?: string
          p_availability_confirmed?: boolean
          p_id: string
          p_message?: string
          p_role?: string
          p_terms_acknowledged?: boolean
        }
        Returns: string
      }
      submit_problem_solution: {
        Args: { p_body: string; p_problem_id: string; p_title?: string }
        Returns: string
      }
      submit_report: {
        Args: {
          p_details?: string
          p_reason: string
          p_target_id: string
          p_target_type: string
        }
        Returns: string
      }
      submit_tool: {
        Args: {
          p_description?: string
          p_name: string
          p_pricing?: string
          p_slug: string
          p_url: string
        }
        Returns: string
      }
      submit_tool_offer: {
        Args: {
          p_description?: string
          p_eligibility?: string
          p_expires_at?: string
          p_redemption_url?: string
          p_title: string
          p_tool_id: string
        }
        Returns: string
      }
      submit_tool_review: {
        Args: {
          p_rating: number
          p_review?: string
          p_tool_id: string
          p_use_case?: string
        }
        Returns: string
      }
      submit_tool_with_details: {
        Args: {
          p_category_id?: string
          p_description?: string
          p_logo_url?: string
          p_name: string
          p_pricing?: string
          p_slug: string
          p_url: string
        }
        Returns: string
      }
      toggle_message_pin: { Args: { p_message_id: string }; Returns: boolean }
      toggle_message_reaction: {
        Args: { p_message_id: string; p_reaction: string }
        Returns: boolean
      }
      toggle_message_star: { Args: { p_message_id: string }; Returns: boolean }
      unblock_user: { Args: { p_user_id: string }; Returns: boolean }
      update_ai_tool: {
        Args: {
          p_description: string
          p_logo_url?: string
          p_name: string
          p_pricing?: string
          p_pricing_details?: string
          p_tool_id: string
          p_url: string
          p_use_cases?: string
        }
        Returns: string
      }
      update_service_details: {
        Args: { p_content_id: string; p_details: Json }
        Returns: string
      }
      update_submitted_tool: {
        Args: {
          p_category_id?: string
          p_description?: string
          p_logo_url?: string
          p_name: string
          p_pricing?: string
          p_tool_id: string
          p_url: string
        }
        Returns: string
      }
      update_submitted_tool_offer: {
        Args: {
          p_description?: string
          p_eligibility?: string
          p_expires_at?: string
          p_offer_id: string
          p_redemption_url?: string
          p_title: string
        }
        Returns: string
      }
      update_team_opening: {
        Args: {
          p_description: string
          p_details?: Json
          p_event_name: string
          p_id: string
          p_positions_available: number
          p_role_title: string
          p_skills?: string[]
          p_title: string
          p_visibility: Database["studos_v2"]["Enums"]["visibility_kind"]
        }
        Returns: string
      }
      update_user_settings: { Args: { p_preferences: Json }; Returns: Json }
      validate_team_opening_details: {
        Args: { p_details: Json }
        Returns: undefined
      }
      withdraw_collaboration_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      withdraw_tool_review: { Args: { p_tool_id: string }; Returns: boolean }
    }
    Enums: {
      content_kind:
        | "achievement"
        | "story"
        | "project"
        | "idea"
        | "poll"
        | "help_request"
        | "problem"
        | "service"
        | "team_opening"
        | "resource"
      publication_state: "draft" | "published" | "archived" | "removed"
      request_state: "pending" | "accepted" | "rejected" | "withdrawn"
      visibility_kind: "public" | "institution" | "private"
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
  studos_v2: {
    Enums: {
      content_kind: [
        "achievement",
        "story",
        "project",
        "idea",
        "poll",
        "help_request",
        "problem",
        "service",
        "team_opening",
        "resource",
      ],
      publication_state: ["draft", "published", "archived", "removed"],
      request_state: ["pending", "accepted", "rejected", "withdrawn"],
      visibility_kind: ["public", "institution", "private"],
    },
  },
} as const
